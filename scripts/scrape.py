"""הורדת קובצי המחירים מהרשתות – סבב אחד בלבד, ואז יוצאים.

משתמשים בחבילת il-supermarket-scraper (אותו סורק שבתוך תמונת הדוקר),
אבל עם single_pass=True: הדוקר רץ בלולאה בלי סוף (ישן חצי שעה בין סבבים).
"""
import os

from il_supermarket_scarper.scrapper_runner import MainScrapperRunner

scrapers = [s.strip() for s in os.environ["SCRAPERS"].split(",") if s.strip()]
types = [t.strip() for t in os.environ.get("FILE_TYPES", "STORE_FILE,PRICE_FULL_FILE").split(",") if t.strip()]

print("רשתות:", ", ".join(scrapers))
print("סוגי קבצים:", ", ".join(types))

runner = MainScrapperRunner(
    enabled_scrapers=scrapers,
    multiprocessing=len(scrapers),  # כל הרשתות במקביל
    output_configuration={"output_mode": "disk", "base_storage_path": "dumps"},
    status_configuration={"database_type": "json", "base_path": "dumps/status"},
)
runner.run(files_types=types, single_pass=True, when_date="latest")
print("ההורדה הסתיימה.")
