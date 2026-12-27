module.exports = {
  apps: [{
    name: 'avantcrm-api',
    cwd: __dirname,
    script: 'apps/api/dist/main.js',
    node_args: '--max-old-space-size=256 --env-file=.env',
    out_file: './logs/avantcrm-api-out.log',
    error_file: './logs/avantcrm-api-error.log',
    merge_logs: true,
    log_date_format: 'YYYY-MM-DD HH:mm:ss.SSS Z',
    env: {
      NODE_ENV: 'production',
      PORT: '3100',
    },
  }],
};
