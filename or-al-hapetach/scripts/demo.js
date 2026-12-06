'use strict';
// משחק דוגמה: 9 משפחות לדוגמה מוגדרות מראש, מצב נקי (data-demo). לא נוגע בנתוני המשחק האמיתי.
const path = require('path');
const root = path.join(__dirname, '..');
process.env.FAMILIES_FILE = process.env.FAMILIES_FILE || path.join(root, 'content', 'families.example.json');
process.env.DATA_DIR = path.join(root, 'data-demo');
process.env.RESET = '1';
console.log('\n  *** משחק דוגמה: משפחות לדוגמה, מצב נקי ***');
require('../server.js');
