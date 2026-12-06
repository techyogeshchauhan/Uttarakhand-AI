"""Password reset emails (English + Hindi), as plain text and HTML."""
from html import escape
from typing import Tuple

from app.config.settings import Config

BRAND = 'Uttarakhand Tourism AI'


def _layout(body_html: str) -> str:
    return f"""<!DOCTYPE html>
<html><body style="margin:0;padding:0;background:#f5f5f4;font-family:Segoe UI,Arial,sans-serif;color:#292524">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f5f5f4;padding:24px 12px">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:14px;overflow:hidden;border:1px solid #e7e5e4">
        <tr><td style="background:linear-gradient(90deg,#047857,#0f766e);background-color:#047857;padding:20px 28px;color:#ffffff">
          <div style="font-size:20px;font-weight:700">{BRAND}</div>
          <div style="font-size:13px;opacity:.9">देवभूमि उत्तराखंड · Land of Gods</div>
        </td></tr>
        <tr><td style="padding:28px">{body_html}</td></tr>
        <tr><td style="padding:16px 28px;background:#fafaf9;font-size:12px;color:#78716c;border-top:1px solid #e7e5e4">
          This is an automated message from {BRAND}. Please do not reply.
        </td></tr>
      </table>
    </td></tr>
  </table>
</body></html>"""


def password_reset_email(name: str, link: str) -> Tuple[str, str, str]:
    """(subject, text, html) for the reset link email"""
    minutes = Config.PASSWORD_RESET_TTL_MINUTES
    subject = f'Reset your {BRAND} password'
    greeting = f'Namaste {name},' if name else 'Namaste,'
    text = f"""{greeting}

We received a request to reset the password for your {BRAND} account.
Open this link to choose a new password (it works once and expires in {minutes} minutes):

{link}

If you did not ask for this, you can ignore this email - your password will not change.

---
नमस्ते, आपके खाते का पासवर्ड बदलने का अनुरोध मिला है। नया पासवर्ड बनाने के लिए ऊपर दिया गया लिंक खोलें।
यह लिंक {minutes} मिनट तक और केवल एक बार काम करेगा। अगर यह अनुरोध आपने नहीं किया, तो इस ईमेल को अनदेखा करें।
"""
    safe_link = escape(link, quote=True)
    html = _layout(f"""
      <p style="margin:0 0 14px;font-size:16px">{escape(greeting)}</p>
      <p style="margin:0 0 20px;line-height:1.55">We received a request to reset the password for your {BRAND} account.
        Click the button below to choose a new password.</p>
      <p style="margin:0 0 24px;text-align:center">
        <a href="{safe_link}" style="display:inline-block;background:#047857;color:#ffffff;text-decoration:none;font-weight:600;padding:12px 28px;border-radius:10px">Reset password</a>
      </p>
      <p style="margin:0 0 8px;font-size:13px;color:#57534e">This link works once and expires in {minutes} minutes.
        If the button does not work, copy this address into your browser:</p>
      <p style="margin:0 0 20px;font-size:12px;word-break:break-all"><a href="{safe_link}" style="color:#047857">{safe_link}</a></p>
      <p style="margin:0 0 20px;font-size:13px;color:#57534e">If you did not ask for this, ignore this email - your password will not change.</p>
      <p style="margin:0;padding-top:16px;border-top:1px solid #e7e5e4;font-size:13px;color:#57534e;line-height:1.6">
        नमस्ते, आपके खाते का पासवर्ड बदलने का अनुरोध मिला है। नया पासवर्ड बनाने के लिए ऊपर दिया गया बटन दबाएँ।
        यह लिंक {minutes} मिनट तक और केवल एक बार काम करेगा। अगर यह अनुरोध आपने नहीं किया, तो इस ईमेल को अनदेखा करें।
      </p>""")
    return subject, text, html


def password_changed_email(name: str) -> Tuple[str, str, str]:
    """(subject, text, html) confirming the password was changed"""
    subject = f'Your {BRAND} password was changed'
    greeting = f'Namaste {name},' if name else 'Namaste,'
    login_link = f'{Config.FRONTEND_URL}/login'
    text = f"""{greeting}

The password for your {BRAND} account was just changed, and you have been signed out on other devices.

If this was you, no action is needed. If it was not, reset your password straight away at {login_link}
(choose "Forgot password?").

---
आपके खाते का पासवर्ड अभी बदला गया है। अगर यह आपने नहीं किया, तो तुरंत "Forgot password?" से पासवर्ड बदलें।
"""
    html = _layout(f"""
      <p style="margin:0 0 14px;font-size:16px">{escape(greeting)}</p>
      <p style="margin:0 0 14px;line-height:1.55">The password for your {BRAND} account was just changed,
        and you have been signed out on other devices.</p>
      <p style="margin:0 0 20px;line-height:1.55">If this was you, no action is needed. If it was not,
        <a href="{escape(login_link, quote=True)}" style="color:#047857">reset your password</a> straight away
        (choose "Forgot password?").</p>
      <p style="margin:0;padding-top:16px;border-top:1px solid #e7e5e4;font-size:13px;color:#57534e">
        आपके खाते का पासवर्ड अभी बदला गया है। अगर यह आपने नहीं किया, तो तुरंत "Forgot password?" से पासवर्ड बदलें।
      </p>""")
    return subject, text, html
