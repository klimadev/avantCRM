import { createDatabase } from './database.js';

const db = createDatabase();
db.$client.close();
