import csv
from pathlib import Path
from .config import ROOT_DIR

SAMPLE_ROWS = [
    ["NCRP-2026-1001", "Maharashtra", "Online Financial Fraud", "UPI Fraud", "2026-12-10", "45000", "Received SMS warning SBI account block. Clicked https://sbi-kyc-update.xyz/login and entered OTP; also paid verification fee to sbihelp@ybl. Caller number +91-9876543210."],
    ["NCRP-2026-1002", "Karnataka", "Online Financial Fraud", "Investment Scam", "2026-12-11", "185000", "Lured by Telegram channel @crypto_alpha_vip (t.me/crypto_alpha_vip) to deposit USDT on https://crypto-double.vip/deposit. Support email care@crypto-double.vip."],
    ["NCRP-2026-1003", "Delhi", "Online Job Fraud", "Task Scam", "2026-12-12", "62000", "WhatsApp message https://wa.me/919811223344 offered hotel rating tasks via @hotel_review_tasks. Paid deposit to hotelwork@ibl and link https://rzp.io/l/taskpay22."],
    ["NCRP-2026-1004", "Tamil Nadu", "Cyber Crime Against Public", "Fake Government Site", "2026-12-13", "8500", "Saw Facebook ad https://facebook.com/solar.subsidy.in linking to https://pm-kisan-bonus.top demanding subsidy release fee on solar.gov@ybl."],
    ["NCRP-2026-1005", "Telangana", "Online Financial Fraud", "Fake Loan App", "2026-12-14", "24000", "Applied for instant loan on https://instantloan-india.top emailed from docs@instantloan-india.top; agent demanded fee via payloan24@axl."],
    ["NCRP-2026-1006", "Gujarat", "E-Commerce Fraud", "Fake Shopping Site", "2026-12-15", "19500", "Instagram page @luxewatch_in (https://instagram.com/luxewatch_in) sold luxury watch via https://megadeal-electronics.shop and https://cashfree.com/pay/mega123."],
    ["NCRP-2026-1007", "West Bengal", "Online Financial Fraud", "Fake Customer Care", "2026-12-16", "31000", "Searched courier refund helpline and called 8800112233 listed on https://courier-refund-help.online. Forced transfer to refund99@okhdfcbank."],
    ["NCRP-2026-1008", "Uttar Pradesh", "Phishing", "Banking Reward Phishing", "2026-12-17", "54000", "Received email security@hdfc-reward-claim.xyz pointing to https://hdfc-reward-claim.xyz/redeem. Lost money via card capture form."],
    ["NCRP-2026-1009", "Rajasthan", "Online Financial Fraud", "FASTag Scam", "2026-12-18", "12400", "SMS claimed FASTag blacklisted; visited https://fastag-block-fix.tk and transferred Rs 12400 to fastagdesk@ibl. Helpline 9444555666."],
    ["NCRP-2026-1010", "Kerala", "Online Financial Fraud", "Challan Scam", "2026-12-19", "4500", "Traffic e-challan alert redirected to https://challan-pay-online.xyz/fine and https://paytm.me/challan45 with mobile 9123456789."],
    ["", "", "", "", "2026-12-20", "invalid", ""],  # Intentional malformed row for quarantine testing
    ["NCRP-2026-1012", "Punjab", "Phishing", "Postal Scam", "2026-12-21", "1800", "Fake India Post delivery hold at https://indiapost-track.shop/address?id=44 asking Rs 1800 via gift card or https://paytm.me/indpost44."],
]


def generate_sample_csv(out_path: Path | None = None) -> Path:
    target = out_path or (ROOT_DIR / "data" / "sample_ncrp_complaints.csv")
    target.parent.mkdir(parents=True, exist_ok=True)
    with target.open("w", newline="", encoding="utf-8") as f:
        writer = csv.writer(f)
        writer.writerow([
            "Acknowledgement No",
            "State/UT",
            "Category",
            "Sub Category",
            "Incident Date",
            "Amount Lost (INR)",
            "Crime Additional Information",
        ])
        writer.writerows(SAMPLE_ROWS)
    return target


if __name__ == "__main__":
    p = generate_sample_csv()
    print(f"Generated sample CSV at {p}")
