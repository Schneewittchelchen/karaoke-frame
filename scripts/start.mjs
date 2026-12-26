// Startet den gebauten Server, nur auf diesem Rechner erreichbar. Anderer Port: Umgebungsvariable PORT.
process.env.HOST = '127.0.0.1';
process.env.PORT ||= '3000';
console.log(`\nKaraoke Frame: http://127.0.0.1:${process.env.PORT}\n`);
await import('../.output/server/index.mjs');
