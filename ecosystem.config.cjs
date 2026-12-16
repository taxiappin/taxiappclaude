// PM2 config — used when running WITHOUT Docker
// Start: pm2 start ecosystem.config.cjs
// Status: pm2 list
// Logs: pm2 logs taxiapp
module.exports = {
  apps: [{
    name: 'taxiapp',
    script: 'server/src/index.ts',
    interpreter: 'node',
    interpreter_args: '--import=tsx/esm',
    instances: process.env.WEB_CONCURRENCY || 2,
    exec_mode: 'cluster',
    watch: false,
    max_memory_restart: '512M',
    env_production: {
      NODE_ENV: 'production',
      PORT: 8787,
    },
    error_file: 'logs/error.log',
    out_file: 'logs/out.log',
    log_date_format: 'YYYY-MM-DD HH:mm:ss',
  }]
}
