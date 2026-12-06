"""Outgoing email (SMTP), used for password reset.

MAIL_BACKEND=smtp sends through SMTP_HOST; MAIL_BACKEND=console only writes
the message to the log, so development works without a mail account.
Emails are sent on a background thread so a slow mail server never delays
the API response (and response time does not reveal whether an account exists).
"""
import smtplib
import ssl
import threading
from email.message import EmailMessage
from email.utils import formataddr, make_msgid, parseaddr

from app.config.settings import Config
from app.utils.logger import logger

SMTP_TIMEOUT_SECONDS = 20


class EmailError(Exception):
    """Raised when an email could not be sent"""


def _build_message(to: str, subject: str, text: str, html: str = '') -> EmailMessage:
    name, address = parseaddr(Config.MAIL_FROM)
    msg = EmailMessage()
    msg['From'] = formataddr((name, address)) if name else address
    msg['To'] = to
    msg['Subject'] = subject
    msg['Message-ID'] = make_msgid(domain=address.split('@')[-1] if '@' in address else None)
    msg.set_content(text)
    if html:
        msg.add_alternative(html, subtype='html')
    return msg


def send_email(to: str, subject: str, text: str, html: str = '') -> None:
    """Send an email now. Raises EmailError on failure."""
    msg = _build_message(to, subject, text, html)

    if Config.MAIL_BACKEND != 'smtp':
        logger.info(f"[console mail] To: {to} | Subject: {subject}\n{text}")
        return

    if not Config.SMTP_HOST:
        raise EmailError('SMTP_HOST is not configured')

    context = ssl.create_default_context()
    try:
        if Config.SMTP_SECURITY == 'ssl':
            server = smtplib.SMTP_SSL(Config.SMTP_HOST, Config.SMTP_PORT, timeout=SMTP_TIMEOUT_SECONDS, context=context)
        else:
            server = smtplib.SMTP(Config.SMTP_HOST, Config.SMTP_PORT, timeout=SMTP_TIMEOUT_SECONDS)
        with server:
            if Config.SMTP_SECURITY == 'starttls':
                server.starttls(context=context)
            if Config.SMTP_USER:
                server.login(Config.SMTP_USER, Config.SMTP_PASSWORD)
            server.send_message(msg)
    except (smtplib.SMTPException, OSError) as e:
        raise EmailError(f'Could not send email: {e}') from e


def send_email_async(to: str, subject: str, text: str, html: str = '') -> None:
    """Send an email in the background; failures are logged, not raised."""
    def worker():
        try:
            send_email(to, subject, text, html)
            logger.info(f"Email sent: '{subject}'")
        except EmailError as e:
            logger.error(f"Email '{subject}' failed: {e}")

    threading.Thread(target=worker, name='send-email', daemon=True).start()


def check_smtp_login() -> None:
    """Connect and log in to the SMTP server without sending anything (for setup checks)."""
    context = ssl.create_default_context()
    if Config.SMTP_SECURITY == 'ssl':
        server = smtplib.SMTP_SSL(Config.SMTP_HOST, Config.SMTP_PORT, timeout=SMTP_TIMEOUT_SECONDS, context=context)
    else:
        server = smtplib.SMTP(Config.SMTP_HOST, Config.SMTP_PORT, timeout=SMTP_TIMEOUT_SECONDS)
    with server:
        if Config.SMTP_SECURITY == 'starttls':
            server.starttls(context=context)
        server.login(Config.SMTP_USER, Config.SMTP_PASSWORD)
