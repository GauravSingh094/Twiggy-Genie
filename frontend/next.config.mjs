const dev = process.env.NODE_ENV === "development";

/** @type {import('next').NextConfig} */
export default {
  output: "export",
  images: { unoptimized: true },
  poweredByHeader: false,
  // in dev only, forward the API to FastAPI so the browser sees one origin; the built site is served by FastAPI itself
  ...(dev && { output: undefined, rewrites: async () => [{ source: "/api/:path*", destination: "http://127.0.0.1:8000/api/:path*" }] }),
};
