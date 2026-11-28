# איפה הכי זול? 🛒

אתר להשוואת סל קניות אישי בין סניפי הסופרמרקטים בישראל.
הנתונים מגיעים מקובצי שקיפות המחירים שהרשתות מחויבות לפרסם לפי חוק, ומתעדכנים אוטומטית כל בוקר.

## מה יש כאן

| קובץ | מה הוא עושה |
|---|---|
| `site/` | האתר עצמו: `index.html`, `app.js`, `style.css`, דפי נגישות/פרטיות/תנאים, `_headers` (כותרות אבטחה) |
| `functions/_middleware.js` | שער הכניסה – רק משתמשים עם שם וסיסמה נכנסים |
| `scripts/build_data.py` | מעבד את קובצי המחירים לקבצים שהאתר קורא |
| `scripts/publish.sh` | מעלה את האתר לענף `site` |
| `.github/workflows/daily.yml` | הרובוט היומי: מוריד מחירים, מעבד ומעלה |
| `.github/workflows/deploy-site.yml` | פריסה מהירה אחרי כל שינוי בעיצוב, ואחרי כל ריצה של הרובוט |
| `src/` | קבצי מקור (העיצוב לפני הטמעת הגופן, יצירת דפי המידע) |

ההורדה מהרשתות נעשית בעזרת פרויקט הקוד הפתוח
[israeli-supermarket-scarpers](https://github.com/OpenIsraeliSupermarkets/israeli-supermarket-scarpers).

## איך זה עובד

1. כל בוקר (05:17) הרובוט ב-GitHub מוריד את קובצי המחירים ומעבד אותם.
2. התוצאה נדחפת לענף `site`.
3. הרובוט שולח את האתר ישירות ל-Cloudflare Pages (פרויקט `zol-site`) בעזרת הסוד `CLOUDFLARE_API_TOKEN`: https://zol-site.pages.dev

## ניהול משתמשים

ב-Cloudflare: Workers & Pages ← zol-site ← Settings ← Variables and Secrets ← הסוד `USERS`.
הפורמט: `user1:password1,user2:password2` (בלי פסיקים או נקודתיים בתוך סיסמה).
ב-Cloudflare: Workers & Pages ← zol-site. אחרי שינוי צריך פריסה מחדש: ב-GitHub ← Actions ← "פריסת האתר" ← Run workflow.
שינוי הסוד מנתק את כל המחוברים.

## אם חלק מהרשתות חסרות

חלק מאתרי הרשתות חוסמים גישה מחוץ לישראל, והשרתים של GitHub נמצאים בחו"ל.
בסוף כל הרצה, בשלב "בדיקה שהורדו קבצים", רואים כמה קבצים הורדו מכל רשת.
אם רשתות חשובות חסרות, אפשר להריץ את הרובוט על מחשב בישראל (self-hosted runner)
ולהגדיר משתנה `RUNNER` עם הערך `self-hosted` ב-Settings ← Secrets and variables ← Actions ← Variables.

## הגדרות אופציונליות (Variables)

| משתנה | ברירת מחדל | הסבר |
|---|---|---|
| `SCRAPERS` | כל הרשתות | רשימת רשתות מופרדת בפסיקים, למשל `SHUFERSAL,RAMI_LEVY,VICTORY` |
| `FILE_TYPES` | `STORE_FILE,PRICE_FULL_FILE` | סוגי הקבצים להורדה |
| `RUNNER` | `ubuntu-latest` | איפה הרובוט רץ |

## מה עוד לא נכלל
- מבצעים (קובצי Promo) – רק מחיר רגיל.
- פירות וירקות במשקל – אין להם ברקוד אחיד בין הרשתות.
