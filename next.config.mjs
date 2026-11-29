/** @type {import('next').NextConfig} */
const nextConfig = {
  distDir: process.env.NEXT_DIST_DIR || ".next",
  serverExternalPackages: ["mongoose", "bcryptjs", "exceljs", "xlsx", "unpdf", "mammoth", "@modelcontextprotocol/sdk", "zod", "@aws-sdk/client-s3"],
};

export default nextConfig;
