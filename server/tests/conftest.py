import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
# Tests call the mailer's `process_once` themselves. No background thread, no real SMTP.
os.environ["AURORA_MAIL_THREAD"] = "off"
