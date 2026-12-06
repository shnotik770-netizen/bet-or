# דוח בדיקות – אור על הפתח (שלד + שלב 1)

הורץ: 2026-12-06T17:43:50.024Z · Chromium אמיתי (Playwright) · מסך 1920×1080 + 9 טלפונים 390×844 + מנחה

**תוצאה: 37/37 בדיקות עברו.**

| # | בדיקה | תוצאה | פירוט |
|---|---|---|---|
| 1 | מסך: לובי עם QR נטען | ✅ |  |
| 2 | מנחה: התחברות עם מפתח | ✅ |  |
| 3 | מנחה: מפתח שגוי לא מקבל מצב | ✅ |  |
| 4 | מסך: H מציג QR למנחה | ✅ |  |
| 5 | הצטרפות: צבע ודמות שנלקחו מושבתים לשאר | ✅ | [true,true] |
| 6 | 9 משפחות הצטרפו | ✅ | 9 |
| 7 | כל המשפחות מחוברות | ✅ |  |
| 8 | משפחה 10: אין שיבוץ (כל הצבעים/דמויות תפוסים) | ✅ |  |
| 9 | פתיחה: המסך עבר לסצנה | ✅ |  |
| 10 | פתיחה: הטלפונים מבקשים להביט במסך | ✅ |  |
| 11 | התחלה: כל 9 הטלפונים נפתחו על נר 1 בו-זמנית (תוך 3 שניות) | ✅ | vCard,vCard,vCard,vCard,vCard,vCard,vCard,vCard,vCard · 31ms |
| 12 | רמז: המגדל הנכון מודגש בטלפון | ✅ |  |
| 13 | רענון באמצע שלב: אותה משפחה, בלי הצטרפות מחדש | ✅ |  |
| 14 | ניתוק: המנחה רואה משפחה מנותקת | ✅ |  |
| 15 | כל 9 המשפחות סיימו את שלב 1 בטלפון | ✅ | [true,true,true,true,true,true,true,true,true] |
| 16 | שלב 1: מגדלים 2/2/2/2 ונר חנוכה 3 קומות | ✅ | {"sukkah":2,"matzah":2,"tzitzit":2,"megillah":2,"chanukah":3} |
| 17 | אחרי שלב 1: כל הטלפונים מציגים את שורת השיחה | ✅ | vLine,vLine,vLine,vLine,vLine,vLine,vLine,vLine,vLine |
| 18 | אחרי שלב 1: נר 1 דולק לכל 9 המשפחות בשרת | ✅ |  |
| 19 | ניתוק: משפחה 3 חזרה לאוויר אחרי חיבור מחדש | ✅ |  |
| 20 | המסך: השורה האחרונה מוצגת בתחתית | ✅ |  |
| 21 | טלפון: טקסט השורה זהה לקובץ התוכן | ✅ |  |
| 22 | שלב 2 (לא נבנה): מסך "בבנייה" ולא קריסה | ✅ |  |
| 23 | השהיה: מסך וטלפונים מציגים שכבת השהיה | ✅ |  |
| 24 | השהיה: שעון המשחק עומד | ✅ |  |
| 25 | מנחה: דילוג מקדם משפחה (נר 2) | ✅ |  |
| 26 | מנחה: תיקון ניקוד +10 שניות נשמר | ✅ |  |
| 27 | טלפון נסגר: המנחה רואה אותו כמנותק | ✅ |  |
| 28 | טלפון חדש מתחבר למשפחה שהתנתקה ושומר התקדמות | ✅ | ברק lit=1 |
| 29 | מנחה: שחרור טלפון מחזיר אותו למסך הצטרפות | ✅ |  |
| 30 | הטלפון המשוחרר נקלט מחדש לאותה משפחה | ✅ |  |
| 31 | אחרי הפעלה מחדש של השרת: כל המשפחות חזרו ונשמרו | ✅ | [1,1,1,1,1,1,1,2,1] |
| 32 | אחרי הפעלה מחדש: המשחק מושהה עד שהמנחה ממשיך | ✅ |  |
| 33 | משפחה 1 סיימה את כל 8 הנרות ודורגה ראשונה | ✅ | rank=1 |
| 34 | משפחה 2 סיימה ודורגה שנייה | ✅ |  |
| 35 | תיקון ניקוד משנה דירוג (כתר עובר למשפחה 2) | ✅ |  |
| 36 | טלפון של משפחה שסיימה: מסך סיום עם דירוג וזמן | ✅ |  |
| 37 | אין שגיאות קונסול / pageerror / בקשות שנכשלו (מלבד ניתוקי WS מכוונים) | ✅ |  |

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
- screenshots/20-phone-stub.png
- screenshots/21-screen-paused.png
- screenshots/22-host-paused.png
- screenshots/23-phone-claim.png
- screenshots/24-screen-first-finisher.png
- screenshots/25-phone-finished-line.png
- screenshots/26-screen-ranking-after-adjust.png
- screenshots/27-phone-done.png
- screenshots/28-host-race.png
