import tailwind from "@tailwindcss/vite";
export default {
  plugins: [tailwind()],
  server: { strictPort: true },
  build: { target: "es2022" },
};
