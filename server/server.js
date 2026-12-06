const { build } = require('./app');
const port = process.env.PORT || 3000;
build({ logger: true }).listen({ port, host: '0.0.0.0' }).then(() => console.log('Fastify running on port ' + port)).catch(e => { console.error(e); process.exit(1); });
