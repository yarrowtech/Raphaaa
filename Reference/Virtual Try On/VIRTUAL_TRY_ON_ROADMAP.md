# Raphaaa Virtual Try-On Roadmap

## Product Vision

Raphaaa Virtual Try-On should help customers answer three different questions:

1. **Appearance:** Does this style, colour, print, and silhouette suit me?
2. **Fit:** Which size is most likely to fit, and where might it feel tight or loose?
3. **Confidence:** Do I feel confident enough to purchase this product?

These questions require different technologies. The product should therefore be delivered in phases rather than attempting photo-based AR, generative AI, measurement estimation, 3D reconstruction, and cloth simulation simultaneously.

The recommended direction is:

- **Phase 1:** Complete a useful browser-based photo AR experience.
- **Phase 2:** Add high-quality AI-generated photo try-on through an external or self-hosted API.
- **Phase 3:** Add AI-assisted 3D body and garment reconstruction where it creates measurable value.
- **Phase 4:** Add advanced fit intelligence, cloth behaviour, outfit layering, and personalization.
- **Phase 5:** Optimize, validate, and scale the system commercially.

> Important: Phase 1 photo AR should be described as a visual style preview. It should not claim measurement-grade sizing accuracy.

---

# Guiding Technical Decisions

## Separate AR, AI Image Rendering, and 3D Rendering

These are related but different systems:

### Photo-Based Browser AR

Photo-based browser AR detects the user's pose in a captured or uploaded photograph and places a garment overlay on that still image. The camera preview is used only for framing and taking the photograph; garment detection and rendering do not run continuously on the camera feed.

### AI Virtual Try-On Image Generation

AI VTON models generate a new, realistic 2D image of the customer wearing the garment. These results can preserve lighting, folds, body shape, and garment appearance better than a simple AR overlay, but generation is slower and normally runs on a GPU server or external API.

### True 3D Reconstruction

True 3D requires actual geometry, pose, textures, garment meshes, rigging, camera calibration, and rendering. An AI API should only be called a 3D solution if it returns usable mesh or point-cloud geometry, body parameters, textures, and multi-view consistency—not merely a generated image that looks three-dimensional.

## Recommended Product Strategy

- Use photo-based browser AR for fast still-image previews, exploration, and engagement.
- Use AI-generated images for a premium high-quality preview.
- Use 3D reconstruction later for multi-angle viewing, movement, measurements, and more advanced fit simulation.
- Use user-entered measurements and garment size charts before trusting camera-derived measurements.

---

# Phase 0 — Research, Data, and Asset Foundation

## Objective

Prepare the catalogue, garment assets, product metadata, privacy rules, analytics, and technical architecture required by every later phase.

## Product Scope Decisions

- Begin with **upper-body garments**:
  - Shirts
  - T-shirts
  - Overshirts
  - Light jackets
  - Short-sleeve products
- Defer highly complex categories:
  - Sarees
  - Flowing dresses
  - Layered ethnic wear
  - Transparent garments
  - Long coats
  - Loose scarves and dupattas
  - Garments with complex reflective materials

## Garment Asset Preparation

For every supported product and colour variant, prepare:

- High-resolution front image.
- Transparent-background garment cutout.
- Optional rear and side images.
- Left shoulder anchor.
- Right shoulder anchor.
- Neckline centre.
- Left and right sleeve anchors.
- Waist or lower-hem anchor.
- Natural garment aspect ratio.
- Maximum safe horizontal and vertical deformation.
- Garment category.
- Sleeve category.
- Fabric category.
- Colour and print information.
- Size-specific garment measurements.
- Product ID, variant ID, SKU, stock, and price mappings.

## Garment Quality Rules

- Avoid inconsistent camera angles between products.
- Avoid mannequin parts remaining in transparent cutouts.
- Preserve logos, buttons, embroidery, and prints.
- Use consistent colour calibration.
- Store original files as well as optimized web derivatives.
- Record which assets are approved for AR and AI processing.

## Privacy and Consent Foundation

- Ask for consent before camera access.
- Explain why the photograph is required.
- Explain where processing happens: browser, Raphaaa server, or third-party AI provider.
- Define whether photographs are stored.
- Define automatic deletion periods.
- Provide a visible **Delete my photo** action.
- Do not use customer photographs to train models without separate explicit consent.
- Avoid retaining body landmarks or measurements unless required.
- Encrypt uploads in transit and at rest.
- Review every external AI provider's data-retention and training policies.

## Analytics Foundation

Track:

- Try-on started.
- Camera selected.
- Upload selected.
- Camera permission granted or denied.
- Photo quality validation passed or failed.
- Product tried.
- Colour changed.
- Size changed.
- Snapshot saved or shared.
- Product added to bag.
- Checkout started.
- Purchase completed after try-on.
- Generation failure.
- Device performance tier.
- User abandonment point.

## Phase 0 Exit Criteria

- At least one supported garment category is selected.
- At least 20–50 catalogue products have approved assets.
- Product and variant metadata are connected to live stock and pricing.
- Privacy policy and consent language are approved.
- Browser and device support targets are agreed.
- Baseline analytics events are defined.

---

# Phase 1 — Complete Photo-Based Browser AR Functionality

## Objective

Deliver a fast, useful, privacy-conscious photo try-on experience that works directly in the browser without requiring an application download or continuous live-video processing.

## Recommended Technology

- React for the experience and state management.
- MediaPipe Pose Landmarker for body landmarks.
- MediaPipe Image Segmenter or pose segmentation for the body mask.
- WebAssembly-based processing as the broad compatibility path.
- Canvas or WebGL for garment composition.
- WebGPU only as an optional accelerated path with feature detection.
- `getUserMedia` for opening the camera preview and capturing a still photograph.
- Existing Raphaaa catalogue, cart, stock, size chart, and checkout APIs.

## Why MediaPipe Is Suitable

MediaPipe can process the Phase 1 still photographs and return:

- Uploaded still images.
- Photographs captured from the browser camera.
- Normalized pose landmarks.
- World-space pose landmarks.
- Optional segmentation masks.

This is enough to create a useful first AR garment overlay without introducing full 3D body reconstruction.

## Camera and Upload Flow

1. User selects **Start Virtual Try-On**.
2. User chooses **Take photo** or **Upload photo**.
3. The interface explains camera and image privacy.
4. If the camera is selected, the preview is used only for framing and the user manually presses the capture button.
5. The camera closes after capture.
6. The system validates the captured or uploaded still image.
7. The system detects body landmarks and segmentation on the photograph.
8. The selected garment is aligned to the body.
9. The user adjusts the garment if necessary.
10. The user changes products, colours, or sizes using the same photograph.
11. The user saves, shares, adds to bag, or continues to the product page.

## Camera Requirements

- Request camera access only after a direct user action.
- Run under HTTPS in production.
- The camera preview is only for composing and capturing a still photograph.
- Do not run pose detection, garment rendering, or virtual try-on continuously over the camera preview.
- Allow the user to press a visible capture button manually.
- Optionally support front and rear camera selection where available.
- Mirror the front-camera preview while saving the captured photograph in the intended orientation.
- Provide clear permission-denied recovery instructions.
- Stop all camera tracks when the user closes or leaves the experience.
- Handle camera-not-found, device-busy, and browser-denied states.

## Phase 1 Camera Features Explicitly Out of Scope

- Live garment overlays on the camera preview.
- Continuous pose tracking.
- Frame-by-frame segmentation or rendering.
- Video recording or video upload.
- Real-time garment movement.
- Live 360-degree turning.
- Live cloth simulation.

The camera is only a convenient way to create the still photograph used by the try-on pipeline.

## Photo Upload Requirements

- Support JPEG, PNG, and WebP.
- Set a reasonable file-size limit.
- Validate MIME type and image dimensions.
- Correct EXIF orientation.
- Allow cropping and rotation.
- Reject blurred, extremely dark, or heavily cropped images.
- Warn when the body is not sufficiently visible.
- Show clear examples of good and bad photos.

## Pose Guidance

Display an on-screen guide asking the user to:

- Face the camera.
- Keep the camera level.
- Keep both shoulders visible.
- Keep arms slightly away from the torso.
- Avoid crossed arms.
- Use even lighting.
- Avoid oversized clothing where possible.
- Maintain sufficient distance from the camera.

## Pose and Landmark Detection

Use landmarks for:

- Shoulder tips.
- Neckline centre.
- Torso centre.
- Elbows.
- Wrists.
- Hips or waist.
- Pose orientation.
- Body-frame validation.

Run landmark detection once per captured or uploaded photograph. No temporal smoothing or frame-to-frame tracking is required in Phase 1.

## Garment Alignment

### Shoulder and Collar Anchors

- Align the garment's left and right shoulders with detected shoulder landmarks.
- Place the neckline relative to the neck and shoulder midpoint.
- Limit deformation to protect logos and buttons.

### Torso Warping

- Adjust width using shoulder and hip relationships.
- Adjust length using shoulder-to-waist or shoulder-to-hip distance.
- Use controlled mesh deformation rather than unrestricted stretching.
- Preserve the garment's original aspect ratio within defined limits.

### Sleeve Alignment

- Start with short sleeves.
- Anchor sleeves to the shoulder and upper-arm vectors.
- Use detected elbow and wrist positions only for supported long-sleeve assets.
- Fall back to a simpler static alignment when landmark confidence is low.

## Segmentation and Occlusion

The first version should support:

- Hands appearing in front of the garment.
- Arms appearing in front of the torso garment when appropriate.
- Hair appearing over collars.
- Garment portions being hidden behind the body.
- Foreground/background separation for cleaner rendering.

Occlusion quality will have a greater effect on perceived realism than decorative animation.

## Phase 1 Rendering

Use lightweight rendering rather than full cloth physics:

- 2D garment mesh deformation.
- Pose-specific still-image warp templates.
- Basic perspective adjustment.
- Brightness and contrast matching.
- Approximate colour-temperature matching.
- Soft collar and hem shadows.
- Optional low-cost fabric motion effects.

## Product Browsing

- Fetch real catalogue products.
- Show real product photography.
- Support mouse-wheel horizontal scrolling.
- Support touch swiping and pointer dragging.
- Centre the closest product after scrolling.
- Provide large left and right controls.
- Keep the first and last products centreable.
- Load products progressively.
- Show loading skeletons and retry states.
- Keep product selection, stock, price, colour, and size synchronized.

## Product and Variant Selection

- Change garment instantly when a product is selected.
- Switch available colours without rescanning.
- Switch sizes without rescanning.
- Hide unavailable variants.
- Show live stock.
- Preserve the selected colour and size when opening product details.

## Phase 1 Size Recommendation

Do not estimate reliable chest, waist, and hip circumferences from a single camera frame.

Ask for:

- Height.
- Usual size.
- Chest measurement.
- Waist measurement.
- Optional hip measurement.
- Preferred fit: slim, regular, or oversized.

Compare these values with garment measurements and brand size charts.

Output:

- Recommended size.
- Alternative size.
- Expected fit: fitted, regular, or loose.
- Expected garment length.
- Confidence: low, medium, or high.
- Reason for the recommendation.

## Fit Visualization

For Phase 1, use descriptive fit information:

- Chest: fitted, regular, or loose.
- Shoulders: narrow, aligned, or wide.
- Sleeve: short, expected, or long.
- Length: short, expected, or long.

Avoid presenting a scientific-looking heat map unless it is validated against real garment and body measurements.

## Manual Adjustment Tools

Allow the customer to:

- Move the garment horizontally.
- Move the garment vertically.
- Scale the garment.
- Adjust shoulder width.
- Adjust garment length.
- Reset alignment.
- Toggle the garment overlay.
- Compare before and after.

Manual adjustment is important because pose detection will not be perfect on every body, device, or photograph.

## User-Facing Features

- Camera photo-capture mode.
- Photo upload mode.
- Optional front/rear camera selection before capture.
- Photo validation.
- Pose instructions.
- Real product carousel.
- Product, colour, and size switching.
- Zoom.
- Front-view AR overlay.
- Basic side-angle detection where assets support it.
- Snapshot capture.
- Before/after comparison.
- Save look.
- Download image.
- Share through WhatsApp or a private link.
- Add the exact product variant to cart.
- Continue to product details.
- Continue to checkout.
- Delete photo.

## Accessibility

- Full keyboard operation.
- Visible focus states.
- Accessible camera and upload controls.
- Text alternatives for visual states.
- Reduced-motion support.
- High-contrast controls.
- Instructions that do not rely only on colour.
- Screen-reader announcements for processing, success, and errors.

## Performance Targets

- Load the AR model only after the user starts try-on.
- Keep the initial storefront bundle unaffected.
- Use a Web Worker where practical.
- Resize captured photographs to an appropriate inference resolution.
- Run pose and segmentation inference once for each selected photograph.
- Reuse the detected landmarks and segmentation mask while the user changes products, colours, and sizes.
- Keep rendering separate from photo analysis.
- Cache garment assets.
- Dispose of tensors, masks, camera tracks, object URLs, and GPU resources.
- Provide a static photo fallback on unsupported devices.

## Phase 1 Accuracy Language

Use language such as:

- Visual preview.
- Estimated appearance.
- Approximate alignment.
- Size recommendation.
- Fit estimate.

Avoid claims such as:

- Exact fit.
- Perfect measurements.
- Guaranteed size.
- Physically accurate drape.
- True 360° view without actual multi-view data.

## Phase 1 Success Metrics

- Try-on start rate.
- Successful camera or upload completion rate.
- Median time to first preview.
- Landmark and segmentation success rate.
- Product-switch response time.
- Add-to-cart rate after try-on.
- Checkout conversion after try-on.
- Size-related return rate.
- User-reported alignment quality.
- Crash and camera failure rate.

## Phase 1 Exit Criteria

- Photo capture, upload, analysis, and AR compositing work on agreed mobile and desktop browsers.
- The supported product category has production garment assets.
- Pose landmarks and segmentation are consistent across supported captured and uploaded photographs.
- Hands and arms have acceptable occlusion.
- Products and variants use live catalogue data.
- Exact variants can be added to the real cart.
- Camera and image data follow the approved privacy policy.
- Unsupported devices receive a useful fallback.
- Customer testing confirms the preview improves purchase confidence.

---

# Phase 2 — High-Quality AI Photo Try-On API

## Objective

Add a premium generated preview that produces a more realistic still image than the browser AR overlay.

## Recommended User Experience

Offer two modes:

- **Photo AR:** Fast garment compositing on a captured or uploaded still image.
- **Generate realistic preview:** Slower but higher quality.

The user should not have to upload the photo again when switching from AR to AI mode.

## AI API Inputs

- Customer image.
- Selected garment image.
- Garment category.
- Garment mask or transparent image.
- Human segmentation mask if required.
- Pose map if required.
- Desired output resolution.
- Optional seed or consistency identifier.
- User consent and deletion policy metadata.

## AI API Outputs

At minimum:

- Generated try-on image.
- Request ID.
- Processing status.
- Failure reason.
- Confidence or quality indicators where supported.
- Content-safety result.
- Generation metadata.

## AI Provider Evaluation

Evaluate providers on:

- Garment fidelity.
- Logo and print preservation.
- Face and identity preservation.
- Skin-tone preservation.
- Hand and hair quality.
- Body-shape preservation.
- Performance on Indian clothing and Raphaaa categories.
- Generation latency.
- Cost per image.
- Concurrent request limits.
- Commercial usage rights.
- Image-retention policy.
- Training-data policy.
- Geographic data processing.
- SLA and availability.
- API versioning.
- Moderation behaviour.
- Ability to delete source and generated images.

## Required AI Safeguards

- Do not silently change the customer's body shape.
- Do not alter skin tone.
- Do not modify face identity unnecessarily.
- Mark the output as AI-generated or AI-enhanced.
- Allow immediate deletion.
- Reject unsupported or unsafe images with clear messaging.
- Avoid using generated images as evidence of guaranteed fit.

## AI Generation UX

- Show estimated processing time.
- Provide a visible progress state.
- Allow users to continue browsing while generation runs.
- Notify the user when the image is ready.
- Support retry without another upload.
- Preserve the selected garment and variant.
- Allow before/after comparison.
- Allow two generated styles to be compared.
- Cache results for the same customer image and garment where permitted.

## Architecture

```text
Captured or uploaded photograph
      ↓
Secure Raphaaa backend
      ↓
Image validation and normalization
      ↓
AI VTON provider or self-hosted GPU service
      ↓
Quality and safety checks
      ↓
Temporary result storage
      ↓
Customer preview
```

Do not expose third-party AI credentials in the browser.

## Phase 2 Metrics

- AI generation completion rate.
- Median and 95th percentile generation time.
- Cost per successful generation.
- Retry rate.
- User acceptance rate.
- Save and share rate.
- Add-to-cart conversion after AI preview.
- Garment fidelity score.
- Identity-preservation complaints.
- AI-related return-rate impact.

## Phase 2 Exit Criteria

- Provider privacy and commercial terms are approved.
- Garment fidelity is acceptable across supported categories.
- Identity and skin-tone preservation are validated.
- Median generation latency meets the agreed target.
- Failed generations have usable recovery flows.
- Costs remain within the approved per-session budget.
- AI output improves conversion or customer confidence in controlled testing.

---

# Phase 3 — AI-Assisted 3D Body and Garment Rendering

## Objective

Introduce actual 3D representations for multi-angle viewing, more consistent movement, and better geometry-aware garment placement.

## Critical Vendor Requirement

Confirm whether the selected AI API returns:

- A body mesh.
- A garment mesh.
- A point cloud.
- UV coordinates.
- Textures.
- Skeleton or rig.
- Pose parameters.
- Camera parameters.
- Multi-view consistent outputs.
- Commercial rights to generated geometry.

If the API only returns a realistic image, it belongs to Phase 2 rather than Phase 3.

## 3D Body Reconstruction

Potential inputs:

- Front photograph.
- Side photograph.
- User height.
- Optional reference object.
- Optional front and side photographs.
- Camera metadata.

Potential outputs:

- Body mesh.
- Skeleton.
- Pose.
- Shape parameters.
- Approximate body measurements.
- Reconstruction confidence.

## SMPL and Parametric Models

SMPL, SMPL-X, and similar models can help represent body pose and shape, but commercial use requires a licensing review. Do not assume that research model weights or implementations are commercially usable.

Before adoption, verify:

- Commercial model license.
- Code license.
- Training-data restrictions.
- Redistribution restrictions.
- Whether generated meshes can be stored or shared.
- Whether the model may be used to train commercial systems.

## 3D Garment Requirements

Each supported garment may require:

- Clean garment mesh.
- Correct topology.
- UV map.
- High-quality texture.
- Material parameters.
- Size-specific geometry.
- Sewing patterns where available.
- Rigging or attachment definitions.
- Collision parameters.
- Fabric properties.
- Front, side, and rear reference validation.

Generating a believable garment mesh from one product photograph may be insufficient for accurate simulation.

## 3D Viewer Features

- Front, side, and rear views.
- Controlled rotation.
- User-controlled camera.
- Pose switching.
- Multi-angle snapshots.
- Garment visibility toggle.
- Body/avatar visibility toggle.
- Size comparison.
- Basic animation.
- Lighting presets.

## Measurement Estimation

Camera-derived measurements should include:

- A confidence score.
- Clear capture requirements.
- Perspective correction.
- Camera calibration.
- Multiple views where practical.
- Validation against manual measurements.
- Error ranges rather than false precision.

Example:

- Prefer: `Estimated chest: 96–100 cm, medium confidence`.
- Avoid: `Exact chest: 97.3 cm`.

## Phase 3 Metrics

- Reconstruction success rate.
- Average mesh-processing time.
- Multi-view consistency.
- Measurement error compared with manual measurements.
- Garment alignment error.
- Device rendering performance.
- 3D asset production cost per SKU.
- Customer usage of side and rear views.
- Conversion and return-rate impact.

## Phase 3 Exit Criteria

- Commercial licenses are approved.
- Actual 3D geometry is returned or generated reliably.
- Measurements are validated against a representative customer sample.
- Multi-view output remains consistent.
- Supported garments have production-ready 3D assets.
- 3D rendering works acceptably on target devices.
- The feature provides measurable value over Phase 2 images.

---

# Phase 4 — Advanced Fit, Cloth Physics, and Outfit Intelligence

## Objective

Improve realism, fit explanation, garment movement, and outfit creation after the core AR, AI, and 3D foundations are validated.

## Cloth Physics

Potential fabric properties:

- Weight.
- Stretch.
- Shear.
- Bend resistance.
- Thickness.
- Friction.
- Drape.
- Wrinkle tendency.
- Transparency.
- Reflectivity.

Start with fabric classes rather than SKU-specific laboratory measurements:

- Stiff denim.
- Lightweight cotton.
- Cotton slub.
- Linen.
- Silk-like fabric.
- Knit fabric.
- Structured jacket material.

## Fit Heat Map

Only introduce a fit heat map after validating body and garment measurements.

Possible display:

- Green: expected ease.
- Amber: close fit.
- Red: likely tight.
- Blue: excess looseness.

Always explain that the heat map is an estimate.

## Movement and Pose Testing

- Arms raised.
- Arms crossed.
- Side turn.
- Sitting approximation.
- Shoulder rotation.
- Elbow bending.
- Hem movement.
- Sleeve movement.

## Outfit Layering

Add only after single-garment rendering is stable.

Support:

- Top and bottom.
- Shirt and jacket.
- Tuck and untuck.
- Open and closed outerwear.
- Accessories.
- Complete-look purchase.

Layering requires garment-to-garment occlusion, thickness, collision, and ordering rules.

## Personalization

- Recently tried products.
- Saved looks.
- Preferred fit.
- Purchase history.
- Return history.
- Size history by category.
- Recommended colours.
- Similar silhouettes.
- Outfit recommendations.

## Phase 4 Exit Criteria

- Fit outputs are validated and explainable.
- Cloth classes produce distinguishable, believable results.
- Outfit layering does not introduce unacceptable artefacts.
- Personalization complies with privacy expectations.
- Advanced features improve conversion or reduce returns.

---

# Phase 5 — Commercial Scale and Continuous Improvement

## Objective

Operate Virtual Try-On reliably across a growing catalogue, customer base, device range, and AI workload.

## Platform Requirements

- Model and asset versioning.
- Feature flags.
- A/B testing.
- Provider failover.
- Request queues.
- GPU autoscaling.
- Cost limits.
- Rate limiting.
- Abuse protection.
- Observability.
- Error monitoring.
- Performance monitoring.
- Data-retention automation.
- Automated image deletion.
- Model-quality regression testing.

## Catalogue Operations

- Admin workflow for approving AR assets.
- Anchor-point editor.
- Garment cutout review.
- 3D asset review.
- AI output quality review.
- Variant synchronization.
- Failed-product reporting.
- Bulk asset processing.

## Quality Assurance Matrix

Test across:

- Different skin tones.
- Different body shapes.
- Different heights.
- Different genders and presentations.
- Different lighting.
- Different camera qualities.
- Loose and fitted existing clothing.
- Glasses, hair, scarves, and accessories.
- Mobile, tablet, and desktop.
- Chrome, Safari, Edge, and Firefox.
- Low-, mid-, and high-performance devices.

## Business Metrics

- Conversion uplift.
- Add-to-cart uplift.
- Average order value.
- Size-related return reduction.
- Overall return reduction.
- Session duration.
- Try-on completion rate.
- Cost per try-on.
- Cost per converted order.
- Customer satisfaction.
- Repeat usage.

---

# Feature Priority Summary

## Phase 1 — Must Have

- Browser camera photo capture and photo upload.
- Pose detection.
- Person segmentation.
- Garment anchoring.
- Basic occlusion.
- Real catalogue products.
- Touch and mouse product scrolling.
- Colour and size switching.
- Manual alignment controls.
- Snapshot and comparison.
- Privacy and deletion controls.
- Basic measurement-based size recommendation.
- Real cart and product-page integration.
- Mobile and desktop support.

## Phase 1 — Nice to Have

- Optional front/rear camera selection before taking the photo.
- Basic side-angle preview.
- WhatsApp sharing.
- Saved looks.
- Lighting presets.
- Manual photo capture with pose and framing guidance.

## Defer to Phase 2

- Photorealistic generative try-on.
- AI fabric folds.
- AI shadow and lighting synthesis.
- High-resolution generated results.
- Background-aware image generation.

## Defer to Phase 3

- Full 3D body reconstruction.
- True multi-angle body mesh.
- AI-generated garment meshes.
- Camera-derived body measurements.
- True 360° viewer.

## Defer to Phase 4

- Validated fit heat maps.
- Full cloth physics.
- Advanced sleeve deformation.
- Outfit layering.
- Multi-garment collision.
- Movement simulation.

---

# Major Risks and Mitigations

## Risk: AR Looks Like a Flat Sticker

Mitigation:

- Improve segmentation and occlusion.
- Use controlled garment warping.
- Match brightness and colour temperature.
- Add subtle shadows.
- Use higher-quality garment cutouts.

## Risk: Customers Interpret AR as Guaranteed Fit

Mitigation:

- Use clear approximation language.
- Separate visual preview from size recommendation.
- Explain confidence and limitations.
- Avoid unsupported measurements.

## Risk: Poor Performance on Mobile

Mitigation:

- Lazy-load AR dependencies.
- Reduce inference resolution.
- Process fewer frames.
- Use workers.
- Provide a photo-only fallback.
- Keep WebGPU optional.

## Risk: AI Provider Changes Pricing or Terms

Mitigation:

- Use an internal provider abstraction.
- Store provider-neutral job records.
- Benchmark multiple providers.
- Support migration and failover.
- Avoid provider-specific UI assumptions.

## Risk: Privacy Concerns

Mitigation:

- Prefer browser processing in Phase 1.
- Request explicit consent before upload.
- Minimize storage.
- Delete images automatically.
- Provide immediate manual deletion.
- Publish clear retention rules.

## Risk: 3D Project Becomes Too Expensive

Mitigation:

- Prove demand using Phase 1 and Phase 2.
- Restrict 3D to high-value categories.
- Measure incremental value over AI images.
- Build reusable fabric and garment templates.

---

# Recommended Delivery Order

1. Select upper-body catalogue products.
2. Build the garment asset and anchor pipeline.
3. Implement camera and upload validation.
4. Add MediaPipe pose detection for captured and uploaded photographs.
5. Add body segmentation.
6. Implement controlled garment alignment.
7. Add occlusion and lighting adjustments.
8. Connect real catalogue variants and cart actions.
9. Add manual correction tools.
10. Test across representative users and devices.
11. Launch Phase 1 behind a feature flag.
12. Measure engagement, conversion, and returns.
13. Benchmark AI VTON APIs using Raphaaa garments.
14. Launch Phase 2 realistic generated previews.
15. Validate whether true 3D provides enough additional value.
16. Begin Phase 3 only after licensing, data, cost, and accuracy reviews.

---

# Final Recommendation

The proposed direction is strong:

- Complete photo-based browser AR first.
- Add AI APIs later for more realistic rendering.
- Add true 3D only when the selected API and asset pipeline provide actual geometry and multi-view consistency.

This sequence minimizes risk and produces customer value earlier. Phase 1 can validate whether customers use try-on and whether it improves conversion before Raphaaa invests in GPU infrastructure, commercial body-model licenses, 3D garment production, and cloth simulation.

The most important principle is to keep these promises separate:

- **Photo AR answers:** “How might this style look on me in this photograph?”
- **AI VTON answers:** “Can I see a more realistic generated preview?”
- **Size intelligence answers:** “Which size is most likely to fit?”
- **3D simulation eventually answers:** “How might this garment behave around my body from different angles?”

No single model or API should be assumed to answer all four accurately.

---

# Technical References

- [MediaPipe web setup](https://developers.google.com/edge/mediapipe/solutions/setup_web)
- [MediaPipe Pose Landmarker](https://developers.google.com/edge/mediapipe/solutions/vision/pose_landmarker?tab=Web)
- [MediaPipe Image Segmenter](https://developers.google.com/edge/mediapipe/solutions/vision/image_segmenter)
- [MDN getUserMedia](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia)
- [MDN WebGPU](https://developer.mozilla.org/en-US/docs/Web/API/WebGPU_API)
- [TensorFlow.js](https://tensorflow.github.io/tfjs/)
- [Official SMPL FAQ and commercial licensing information](https://smpl.is.tue.mpg.de/faq.html)
- [IDM-VTON paper](https://www.ecva.net/papers/eccv_2024/papers_ECCV/papers/11626.pdf)

