const cwd = __dirname;

module.exports = {
  apps: [
    {
      name: "insightomat",
      cwd,
      script: "npm",
      args: "start -- -H 127.0.0.1 -p 3004",
      env: { NODE_ENV: "production" },
    },
  ],
};
