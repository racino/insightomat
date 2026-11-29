/** @type {import('next').NextConfig} */
const nextConfig = {
  serverExternalPackages: ["mongoose", "bcryptjs", "exceljs", "@modelcontextprotocol/sdk", "zod", "@aws-sdk/client-s3"],
};

export default nextConfig;
