import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import axios from "axios";

/* Product-list cache (stale-while-revalidate): a list seen before renders
   instantly from memory/localStorage while the fresh copy loads. */
const LIST_CACHE_PREFIX = "raphaaa:plist:";
const listMemCache = new Map();
const listKey = (arg = {}) =>
  Object.keys(arg).filter((k) => arg[k] !== undefined && arg[k] !== "" && arg[k] !== null).sort()
    .map((k) => `${k}=${arg[k]}`).join("&");
const readListCache = (key) => {
  if (listMemCache.has(key)) return listMemCache.get(key);
  try {
    const raw = localStorage.getItem(LIST_CACHE_PREFIX + key);
    if (!raw) return null;
    const list = JSON.parse(raw);
    if (Array.isArray(list)) { listMemCache.set(key, list); return list; }
  } catch { /* ignore */ }
  return null;
};
const writeListCache = (key, list) => {
  listMemCache.set(key, list);
  try {
    // Keep only a few lists on disk so localStorage never fills up
    const keys = Object.keys(localStorage).filter((k) => k.startsWith(LIST_CACHE_PREFIX) && k !== LIST_CACHE_PREFIX + key);
    keys.slice(0, Math.max(0, keys.length - 4)).forEach((k) => localStorage.removeItem(k));
    localStorage.setItem(LIST_CACHE_PREFIX + key, JSON.stringify(list));
  } catch { /* quota exceeded — memory cache still works */ }
};

// Async Thunk to fetch products by collections and optional filters
export const fetchProductsByFilters = createAsyncThunk(
  "products/fetchByFilters",
  async (arg, { signal }) => {
    const data = await fetchProductList(arg, signal);
    if (Array.isArray(data)) writeListCache(listKey(arg), data);
    return data;
  },
  { getPendingMeta: ({ arg }) => ({ cached: readListCache(listKey(arg)) }) }
);

const fetchProductList = async ({
    collection,
    size,
    color,
    gender,
    minPrice,
    maxPrice,
    sortBy,
    search,
    category,
    material,
    brand,
    colorFamily,
    minDiscount,
    limit,
  }, signal) => {
    const query = new URLSearchParams();
    if (collection) query.append("collection", collection);
    if (size) query.append("size", size);
    if (color) query.append("color", color);
    if (gender) query.append("gender", gender);
    if (minPrice) query.append("minPrice", minPrice);
    if (maxPrice) query.append("maxPrice", maxPrice);
    if (sortBy) query.append("sortBy", sortBy);
    if (search) query.append("search", search);
    if (category) query.append("category", category);
    if (material) query.append("material", material);
    if (brand) query.append("brand", brand);
    if (colorFamily) query.append("colorFamily", colorFamily);
    if (minDiscount) query.append("minDiscount", minDiscount);
    if (limit) query.append("limit", limit);

    const response = await axios.get(
      `${import.meta.env.VITE_BACKEND_URL}/api/products?${query.toString()}`,
      { signal }
    );
    return response.data;
};

// Async thunk to fetch a single product by ID
export const fetchProductDetails = createAsyncThunk(
  "products/fetchProductDetails",
  async (id, { rejectWithValue }) => {
    // Add validation for the ID
    if (!id || id === 'undefined' || id === undefined) {
      return rejectWithValue('Product ID is required');
    }
    
    try {
      const response = await axios.get(
        `${import.meta.env.VITE_BACKEND_URL}/api/products/${id}`
      );
      return response.data;
    } catch (error) {
      return rejectWithValue(error.response?.data?.message || 'Failed to fetch product details');
    }
  }
);

// Async thunk to update product
export const updateProduct = createAsyncThunk(
  "products/updateProduct",
  async ({ id, productData }, { rejectWithValue }) => {
    // Add validation for the ID
    if (!id || id === 'undefined' || id === undefined) {
      return rejectWithValue('Product ID is required');
    }

    try {
      const response = await axios.put(
        `${import.meta.env.VITE_BACKEND_URL}/api/products/${id}`,
        productData,
        {
          headers: {
              Authorization: `Bearer ${localStorage.getItem("userToken")}`,
          },
        }
      );
      return response.data;
    } catch (error) {
      return rejectWithValue(error.response?.data?.message || 'Failed to update product');
    }
  }
);

// Async thunk to fetch similar products
export const fetchSimilarProducts = createAsyncThunk(
  "products/fetchSimilarProducts", 
  async (id, { rejectWithValue }) => {
    // Add validation for the ID
    if (!id || id === 'undefined' || id === undefined) {
      return rejectWithValue('Product ID is required for fetching similar products');
    }

    try {
      const response = await axios.get(
        `${import.meta.env.VITE_BACKEND_URL}/api/products/similar/${id}`
      );
      return response.data;
    } catch (error) {
      return rejectWithValue(error.response?.data?.message || 'Failed to fetch similar products');
    }
  }
);

const productSlice = createSlice({
    name: "products",
    initialState: {
        products: [],
        selectedProduct: null, // Store the details of the single product
        productDetails: null, 
        similarProducts: [],
        loading: false,
        error: null,
        filters: {
            category: "",
            size: "",
            color: "",
            gender: "",
            brand: "",
            minPrice: "",
            maxPrice: "",
            sortBy: "",
            search: "",
            material: "",
            collection: "",
        },
    },
    reducers: {
        setFilters: (state, action) => {
            state.filters = { ...state.filters, ...action.payload };
        },
        clearFilters: (state) => {
            state.filters = {
                category: "",
                size: "",
                color: "",
                gender: "",
                brand: "",
                minPrice: "",
                maxPrice: "",
                sortBy: "",
                search: "",
                material: "",
                collection: "",
            };
        },
        // Add action to clear errors
        clearError: (state) => {
            state.error = null;
        },
    },
    extraReducers: (builder) => {
        builder
        // handle fetching products by filters
        .addCase(fetchProductsByFilters.pending, (state, action) => {
            state.productsRequestId = action.meta.requestId;
            if (action.meta.cached) {
                // Show the cached list immediately; the fresh one replaces it silently
                state.products = action.meta.cached;
                state.loading = false;
            } else {
                state.loading = true;
            }
            state.error = null;
        })
        .addCase(fetchProductsByFilters.fulfilled, (state, action) => {
            if (state.productsRequestId !== action.meta.requestId) return;
            state.loading = false;
            state.products = Array.isArray(action.payload) ? action.payload : [];
        })
        .addCase(fetchProductsByFilters.rejected, (state, action) => {
            if (state.productsRequestId !== action.meta.requestId) return;
            state.loading = false;
            if (!state.products?.length) state.error = action.payload || action.error.message; // keep cached list on failure
        })

        // Handle fetching single product details
        .addCase(fetchProductDetails.pending, (state) => {
            state.loading = true;
            state.error = null;
            // Clear stale data immediately so the old product never flickers
            state.selectedProduct = null;
            state.similarProducts = [];
        })
        .addCase(fetchProductDetails.fulfilled, (state, action) => {
            state.loading = false;
            state.selectedProduct = action.payload;
        })
        .addCase(fetchProductDetails.rejected, (state, action) => {
            state.loading = false;
            state.error = action.payload || action.error.message;
        })

        // Handle updating a product
        .addCase(updateProduct.pending, (state) => {
            state.loading = true;
            state.error = null;
        })
        .addCase(updateProduct.fulfilled, (state, action) => {
            state.loading = false;
            const updatedProduct = action.payload;
            const index = state.products.findIndex(product => product._id === updatedProduct._id);
            if (index !== -1) {
                state.products[index] = updatedProduct; // Update the product in the list
            } 
        })
        .addCase(updateProduct.rejected, (state, action) => {
            state.loading = false;
            state.error = action.payload || action.error.message;
        })

        // Handle fetching similar products
        .addCase(fetchSimilarProducts.pending, (state) => {
            state.loading = true;
            state.error = null;
        })
        .addCase(fetchSimilarProducts.fulfilled, (state, action) => {
            state.loading = false;
            state.similarProducts = action.payload;
        })
        .addCase(fetchSimilarProducts.rejected, (state, action) => {
            state.loading = false;
            state.error = action.payload || action.error.message;
        });
    },
});

export const { setFilters, clearFilters, clearError } = productSlice.actions;

export default productSlice.reducer;