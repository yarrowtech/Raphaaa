// Shared garment-fit math used by both the live webcam AR stage and the
// static uploaded/captured-photo stage, so a single pose detection always
// produces the same shoulder-anchored placement regardless of the source.

// Shoulders (11/12) are the only landmarks this relies on — hips are
// unreliable in a chest-up shot (out of frame, or hallucinated by the pose
// model right under the chin), so torso size is derived purely from
// shoulder width instead.
export const LEFT_SHOULDER = 11;
export const RIGHT_SHOULDER = 12;

// Minimum landmark confidence before we trust it at all. Kept low —
// visibility scores run conservative on a static photo (vs. video, where
// temporal smoothing helps), and being too strict here was rejecting
// perfectly usable photos outright.
const VISIBLE = 0.3;

// Pose landmarks describe the distance between the shoulder joints, not the
// full visible width of a shirt. The garment also needs room for the outer
// shoulder and the top of each sleeve.
const GARMENT_TO_SHOULDER_RATIO = 1.42;

// Transparent catalogue cut-outs include the collar above the seam joining
// the sleeves/body. Treat this point in the source image as the garment's
// shoulder line and align it with the detected anatomical shoulder line.
// Measured directly off the product cut-out (pixel-scanned for the row
// where the sleeve-top/yoke seam sits): ~20% down from the top of the
// image, below the collar. Using too small a value here anchors a point
// inside the collar to the shoulder landmark, leaving the real seam (and
// the whole garment) drawn too low.
const GARMENT_SHOULDER_Y_RATIO = 0.2;

/**
 * Computes where a garment cut-out of natural size `imageWidth`x`imageHeight`
 * should be placed/rotated/scaled to sit on the shoulders described by
 * `pose`. `pose` is one entry from a PoseLandmarker result's `landmarks`
 * array (normalized 0-1 coordinates); `width`/`height` are the pixel size of
 * the frame the pose was detected against.
 *
 * Returns a placement object on success, or a reason string when the pose
 * wasn't trustworthy enough to place anything.
 */
export function computeGarmentPlacement(pose, width, height, imageWidth, imageHeight) {
  if (!pose) return "no-pose";
  if (!imageWidth || !imageHeight) return "no-pose";

  const toPx = (landmark) => ({ x: landmark.x * width, y: landmark.y * height, visibility: landmark.visibility ?? 1 });
  const leftShoulder = toPx(pose[LEFT_SHOULDER]);
  const rightShoulder = toPx(pose[RIGHT_SHOULDER]);

  if (leftShoulder.visibility < VISIBLE || rightShoulder.visibility < VISIBLE) return "move-closer";

  // This placement is shoulder-anchored only and assumes a close, roughly
  // front-facing upper-body shot — it has no notion of hip/leg geometry or
  // perspective. A full-body photo can still pass the checks below (shoulder
  // width/angle look "reasonable") while the fixed width/height ratios badly
  // misjudge the actual garment scale, bleeding the overlay into the
  // background. Clearly-visible hips are a reliable signal that this is a
  // full-body shot, not the close upper-body shot this math is built for.
  const LEFT_HIP = 23;
  const RIGHT_HIP = 24;
  if ((pose[LEFT_HIP]?.visibility ?? 0) > 0.5 && (pose[RIGHT_HIP]?.visibility ?? 0) > 0.5) {
    return "move-closer";
  }

  const shoulderMid = { x: (leftShoulder.x + rightShoulder.x) / 2, y: (leftShoulder.y + rightShoulder.y) / 2 };
  const shoulderWidth = Math.hypot(rightShoulder.x - leftShoulder.x, rightShoulder.y - leftShoulder.y);
  if (!shoulderWidth) return "move-closer";

  // MediaPipe's LEFT_SHOULDER is the subject's own anatomical left shoulder,
  // which in a normal (non-mirrored) photo sits on the *right* side of the
  // image — so leftShoulder.x > rightShoulder.x there, the opposite of what
  // a naive atan2 assumes. That flips dx's sign and turns a level shoulder
  // line into ~180°. A rectangle rotated 180° looks the same as one at 0°
  // for our purposes, so normalize into (-90°, 90°] instead of trusting
  // which landmark the model happened to call "left" vs "right".
  let angle = Math.atan2(rightShoulder.y - leftShoulder.y, rightShoulder.x - leftShoulder.x);
  if (angle > Math.PI / 2) angle -= Math.PI;
  else if (angle < -Math.PI / 2) angle += Math.PI;

  // A real person's shoulders can't span almost the whole frame width (too
  // close) or be a sliver (too far) — outside that, landmark noise
  // dominates and we'd rather skip than draw something absurd. Kept wide
  // because a deliberately tight chest-up shot can legitimately have
  // shoulders spanning most of the frame.
  if (shoulderWidth < width * 0.05 || shoulderWidth > width * 0.9) return "reframe";

  // Shoulders sitting right at the top edge of the frame means the model
  // has mistaken something near the face/jaw for a shoulder — nothing real
  // is that close to the top edge. Kept small since a tight crop can
  // legitimately put shoulders fairly high up.
  if (shoulderMid.y < height * 0.04) return "reframe";

  const torsoHeight = shoulderWidth * 1.35;

  // Only reject a genuinely flipped/sideways estimate (e.g. the ~180° flip
  // that puts a garment over someone's face) — a natural head/shoulder tilt
  // in a selfie is fine and shouldn't be rejected.
  const ANGLE_LIMIT = Math.PI / 2.5; // ~72°
  if (Math.abs(angle) > ANGLE_LIMIT) return "reframe";

  // The detected points sit at the shoulder joints. A shirt cut-out must be
  // wider than that span to cover the outer shoulders and sleeve heads.
  // Height follows the source asset's aspect ratio; if it runs beyond a
  // plausible torso length, clip the overflow without distorting the shirt.
  const garmentWidth = shoulderWidth * GARMENT_TO_SHOULDER_RATIO;
  const garmentHeight = garmentWidth * (imageHeight / imageWidth);
  const visibleHeight = Math.min(garmentHeight, torsoHeight * 1.5);

  const topY = shoulderMid.y - garmentHeight * GARMENT_SHOULDER_Y_RATIO;

  return { shoulderMid, angle, garmentWidth, garmentHeight, visibleHeight, topY };
}

/**
 * Draws `image` onto `ctx` anchored to the detected shoulders in `pose`.
 * Returns "ok" on a successful draw, or a reason string when it skipped
 * drawing because the pose wasn't trustworthy enough.
 */
export function fitGarmentToPose(ctx, pose, width, height, image) {
  if (!image?.complete || !image.naturalWidth) return "no-pose";

  const placement = computeGarmentPlacement(pose, width, height, image.naturalWidth, image.naturalHeight);
  if (typeof placement === "string") return placement;

  const { shoulderMid, angle, garmentWidth, garmentHeight, visibleHeight, topY } = placement;

  ctx.save();
  ctx.translate(shoulderMid.x, topY);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.rect(-garmentWidth / 2, 0, garmentWidth, visibleHeight);
  ctx.clip();
  ctx.globalAlpha = 0.96;
  ctx.drawImage(image, -garmentWidth / 2, 0, garmentWidth, garmentHeight);
  ctx.restore();
  return "ok";
}
