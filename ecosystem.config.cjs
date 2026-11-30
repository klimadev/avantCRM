module.exports = {
  apps: [{
    name: 'avantcrm-api',
    cwd: __dirname,
    script: 'apps/api/dist/main.js',
    node_args: '--env-file=.env',
    env: {
      NODE_ENV: 'production',
      PORT: '3100',
    },
  }],
};
