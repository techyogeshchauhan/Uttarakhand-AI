"""
Add a travel alert shown in the app's "Active Travel Alerts" section.

Alerts live in the MongoDB `alerts` collection and are hidden automatically
once their --valid-until date has passed.

Example:
    python scripts/add_alert.py --title "Road closure" --severity high \
        --location "Rishikesh-Devprayag" --valid-until 2026-12-20 \
        --message "NH-58 closed due to landslide. Use the alternate route."
"""
import argparse
import os
import sys
from datetime import date

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), '..')))

from app.config.database import get_database  # noqa: E402


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--title', required=True)
    parser.add_argument('--message', required=True)
    parser.add_argument('--location', required=True)
    parser.add_argument('--valid-until', required=True, help='YYYY-MM-DD')
    parser.add_argument('--severity', choices=['low', 'moderate', 'high'], default='moderate')
    parser.add_argument('--type', dest='alert_type', default='safety',
                        help='e.g. weather, road, safety, event')
    args = parser.parse_args()

    try:
        valid_until = date.fromisoformat(args.valid_until)
    except ValueError:
        parser.error('--valid-until must be a date like 2026-12-20')

    db = get_database()
    last = db.alerts.find_one(sort=[('id', -1)])
    next_id = (last['id'] + 1) if last and isinstance(last.get('id'), int) else 1

    db.alerts.insert_one({
        'id': next_id,
        'type': args.alert_type,
        'severity': args.severity,
        'title': args.title,
        'message': args.message,
        'location': args.location,
        'valid_until': valid_until.isoformat(),
    })
    print(f'Added alert #{next_id}, active until {valid_until.isoformat()}')


if __name__ == '__main__':
    main()
