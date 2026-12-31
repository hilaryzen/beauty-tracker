import { type RouteConfig, index, route } from "@react-router/dev/routes";

export default [
  index("routes/home.tsx"),
  route("purchases", "routes/purchases.tsx"),
  route("panning", "routes/panning.tsx"),
  route("settings", "routes/settings.tsx"),
  route("api/usage", "routes/api.usage.ts"),
  route("api/products", "routes/api.products.ts"),
  route("api/purchases", "routes/api.purchases.ts"),
  route("api/configs", "routes/api.configs.ts"),
  route("api/categories", "routes/api.categories.ts"),
] satisfies RouteConfig;