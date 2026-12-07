# דוח בדיקות – אור על הפתח (שלד + שלב 1)

הורץ: 2026-12-07T18:11:49.638Z · Chromium אמיתי (Playwright) · מסך 1920×1080 + 9 טלפונים 390×844 + מנחה

**תוצאה: 36/36 בדיקות עברו.**

| # | בדיקה | תוצאה | פירוט |
|---|---|---|---|
| 1 | מסך: לובי עם QR נטען | ✅ |  |
| 2 | מנחה: התחברות עם מפתח | ✅ |  |
| 3 | מנחה: מפתח שגוי לא מקבל מצב | ✅ |  |
| 4 | מסך: H מציג QR למנחה | ✅ |  |
| 5 | 9 משפחות הצטרפו | ✅ | 9 |
| 6 | כל המשפחות מחוברות | ✅ |  |
| 7 | פתיחה: המסך עבר לסצנה | ✅ |  |
| 8 | פתיחה: הטלפונים מבקשים להביט במסך | ✅ |  |
| 9 | התחלה: כל 9 הטלפונים נפתחו על נר 1 בו-זמנית (תוך 3 שניות) | ✅ | vCard,vCard,vCard,vCard,vCard,vCard,vCard,vCard,vCard · 102ms |
| 10 | רמז: המגדל הנכון מודגש בטלפון | ✅ |  |
| 11 | רענון באמצע שלב: אותה משפחה, בלי הצטרפות מחדש | ✅ |  |
| 12 | ניתוק: המנחה רואה משפחה מנותקת | ✅ |  |
| 13 | כל 9 המשפחות סיימו את שלב 1 בטלפון | ✅ | [true,true,true,true,true,true,true,true,true] |
| 14 | שלב 1: מגדלים 2/2/2/2 ונר חנוכה 3 קומות | ✅ | {"sukkah":2,"tzitzit":2,"megillah":2,"matzah":2,"chanukah":3} |
| 15 | אחרי שלב 1: כל הטלפונים מציגים את שורת השיחה | ✅ | vLine,vLine,vLine,vLine,vLine,vLine,vLine,vLine,vLine |
| 16 | אחרי שלב 1: נר 1 דולק לכל 9 המשפחות בשרת | ✅ |  |
| 17 | ניתוק: משפחה 3 חזרה לאוויר אחרי חיבור מחדש | ✅ |  |
| 18 | המסך: הכרזה ענקית שמשפחה עברה שלב, בלי הסברי שיחה | ✅ |  |
| 19 | טלפון: טקסט השורה (בניסוח פשוט) זהה לקובץ התוכן | ✅ |  |
| 20 | טלפון: בלונים מחברים (הקשר, קודם, אחר כך) | ✅ |  |
| 21 | שלב 2: הסבר גדול לפני ההתחלה ואז המשחק נטען (שלבים 2–8 ב-tests/stages.js) | ✅ |  |
| 22 | השהיה: מסך וטלפונים מציגים שכבת השהיה | ✅ |  |
| 23 | השהיה: שעון המשחק עומד | ✅ |  |
| 24 | מנחה: דילוג מקדם משפחה (נר 2) | ✅ |  |
| 25 | מנחה: תיקון ניקוד +10 שניות נשמר | ✅ |  |
| 26 | טלפון נסגר: המנחה רואה אותו כמנותק | ✅ |  |
| 27 | טלפון חדש מתחבר למשפחה שהתנתקה ושומר התקדמות | ✅ | ברק lit=1 |
| 28 | מנחה: שחרור טלפון מחזיר אותו למסך הצטרפות | ✅ |  |
| 29 | הטלפון המשוחרר נקלט מחדש לאותה משפחה | ✅ |  |
| 30 | אחרי הפעלה מחדש של השרת: כל המשפחות חזרו ונשמרו | ✅ | [1,1,1,1,1,1,1,2,1] |
| 31 | אחרי הפעלה מחדש: המשחק מושהה עד שהמנחה ממשיך | ✅ |  |
| 32 | משפחה 1 סיימה את כל 8 הנרות ודורגה ראשונה | ✅ | rank=1 |
| 33 | משפחה 2 סיימה ודורגה שנייה | ✅ |  |
| 34 | תיקון ניקוד משנה דירוג (כתר עובר למשפחה 2) | ✅ |  |
| 35 | טלפון של משפחה שסיימה: מסך סיום עם דירוג וזמן | ✅ |  |
| 36 | אין שגיאות קונסול / pageerror / בקשות שנכשלו (מלבד ניתוקי WS מכוונים) | ✅ |  |

## שגיאות קונסול

אין.

הודעות WebSocket שצפויות בגלל ניתוקים מכוונים (ניתוק רשת, הפעלה מחדש של השרת): 11. אינן נספרות כשגיאה.

## צילומי מסך

- screenshots/01-screen-lobby-empty.png
- screenshots/02-screen-host-qr.png
- screenshots/03-phone-join-filled.png
- screenshots/04-phone-wait.png
- screenshots/05-screen-lobby-full.png
- screenshots/06-host-lobby.png
- screenshots/07-intro-t06.png
- screenshots/08-intro-t14.png
- screenshots/09-intro-t24.png
- screenshots/10-intro-t31.png
- screenshots/11-phone-stage1-card.png
- screenshots/12-screen-board-start.png
- screenshots/13-phone-hint.png
- screenshots/14-phone-stage1-penalty.png
- screenshots/15-phone-stage1-mid.png
- screenshots/16-phone-stage1-ghost.png
- screenshots/17-phone-stage1-third-floor.png
- screenshots/18-phone-line-card.png
- screenshots/19-screen-board-candle1.png
- screenshots/20-phone-stage2-howto.png
- screenshots/21-phone-stage2.png
- screenshots/22-screen-paused.png
- screenshots/23-host-paused.png
- screenshots/24-phone-claim.png
- screenshots/25-screen-first-finisher.png
- screenshots/26-phone-finished-line.png
- screenshots/27-screen-ranking-after-adjust.png
- screenshots/28-phone-done.png
- screenshots/29-host-race.png
