'use strict';
// מייצר CONTENT.md: כל הטקסט שמופיע במשחק, עם הפניות ומצב אימות. לבדיקה של משפיע לפני האירוע.
const fs = require('fs');
const path = require('path');
const c = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'content', 'content.json'), 'utf8'));
const o = [];
o.push('# טקסטים במשחק "אור על הפתח" – לבדיקה לפני האירוע\n');
o.push(`**מקור השיחה:** ${c.source.title} · ${c.source.url}\n`);
o.push(`${c.source.note}\n`);
const bad = c.stages.filter((s) => !s.line.verified);
o.push(bad.length
  ? `> ⚠ **${bad.length} מתוך 8 השורות מהשיחה טרם אומתו מול הטקסט המקורי, ואין להן הפניה לסעיף.** הן הטיוטה שנמסרה עם הבקשה. יש לאמת כל שורה, להשלים \`ref\` (סעיף) ולסמן \`verified: true\` ב-\`content/content.json\`.\n`
  : '> ✅ כל השורות אומתו מול המקור.\n');
o.push('## השורות מהשיחה (מוצגות בטלפון ובקטן על המסך אחרי כל שלב)\n');
o.push('| נר | שם השלב | השורה | סעיף | מוגה? | אומת? | הערה |\n|---|---|---|---|---|---|---|');
c.stages.forEach((s) => o.push(`| ${s.n} | ${s.name} | ${s.line.text.replace(/\|/g, '/')} | ${s.line.ref || '❓ חסר'} | ${s.line.status || 'מוגה (לפי הטיוטה, לא נבדק)'} | ${s.line.verified ? '✅' : '❌'} | ${s.line.origin} |`));
o.push('\n## טקסט שהוא נוסח המפיק ולא מהשיחה (מסגרת המשחק והוראות)\n');
o.push('| היכן | טקסט | הערה |\n|---|---|---|');
o.push(`| כותרת | ${c.game.title} | |`);
c.intro.lines.forEach((l, i) => o.push(`| סצנת פתיחה, שורה ${i + 1} | ${l} | ${c.intro.origin} |`));
c.stages.forEach((s) => o.push(`| הוראה לפני שלב ${s.n} (${s.name}) | ${s.instruction} | ${s.instructionOrigin} |`));
o.push(`| שלב 1: שמות המגדלים | ${c.stage1.towers.map((t) => t.name).join(', ')} | ${c.stage1.origin} |`);
o.push(`| שלב 1: הודעות | ${c.stage1.wrong} · ${c.stage1.full} · ${c.stage1.bonusFloor} | נוסח המפיק |`);
o.push('\n## רשימת ההידורים לשנה הקרובה (נוסח המפיק, טיוטה, לא מהשיחה: לאישור המשפיע)\n');
c.hiddurim.items.forEach((t, i) => o.push(`${i + 1}. ${t}`));
o.push('\n> הערה: בקוד הטלפון והמסך יש גם תוויות ממשק קצרות (כפתורים כמו "הַמְשֵׁךְ", "יַאלְלָה!", "מֻשְׁהֶה", "נְנַסֶּה שׁוּב") שהן נוסח המפיק בלבד ואינן מהשיחה.');
fs.writeFileSync(path.join(__dirname, '..', 'CONTENT.md'), o.join('\n') + '\n');
console.log('CONTENT.md נוצר');
