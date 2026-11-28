# איפה הכי זול? 🛒

אתר להשוואת סל קניות אישי בין סניפי הסופרמרקטים בישראל.
הנתונים מגיעים מקובצי שקיפות המחירים שהרשתות מחויבות לפרסם לפי חוק, ומתעדכנים אוטומטית כל בוקר.

## מה יש כאן

| קובץ | מה הוא עושה |
|---|---|
| `site/index.html` | האתר עצמו |
| `scripts/build_data.py` | מעבד את קובצי המחירים לקבצים שהאתר קורא |
| `.github/workflows/daily.yml` | הרובוט היומי: מוריד את הקבצים, מעבד ומעלה את האתר |

ההורדה מהרשתות נעשית בעזרת פרויקט הקוד הפתוח
[israeli-supermarket-scarpers](https://github.com/OpenIsraeliSupermarkets/israeli-supermarket-scarpers).

## העלאה לאוויר – פעם אחת

1. **פותחים חשבון** ב-[github.com](https://github.com) (חינם).
2. **יוצרים מאגר חדש**: כפתור ➕ למעלה ← New repository. שם, למשל `zol`. מסמנים **Public** ולוחצים Create.
3. **מעלים את הקבצים**: בעמוד המאגר ← Add file ← Upload files. גוררים את התיקיות `site` ו-`scripts` ואת `README.md`, ולוחצים Commit changes.
4. **מוסיפים את הרובוט**: Add file ← Create new file. בשם הקובץ כותבים בדיוק
   `.github/workflows/daily.yml`
   מדביקים את התוכן של הקובץ `daily.yml` ולוחצים Commit changes.
   (ככה כי מחשבים מסתירים לפעמים תיקיות שמתחילות בנקודה.)
5. **מפעילים את האתר**: Settings ← Pages ← תחת Source בוחרים **GitHub Actions**.
6. **הרצה ראשונה**: לשונית Actions ← "עדכון מחירים יומי" ← Run workflow. ההרצה לוקחת בערך חצי שעה עד שעתיים.
7. **האתר באוויר** בכתובת `https://<שם-המשתמש>.github.io/zol/`.
   מעכשיו הוא יתעדכן לבד כל בוקר.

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
