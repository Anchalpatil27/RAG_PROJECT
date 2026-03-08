from reportlab.platypus import SimpleDocTemplate, Paragraph
from reportlab.lib.styles import getSampleStyleSheet

def generate_pdf():
    doc = SimpleDocTemplate("college_handbook.pdf")
    elements = []
    styles = getSampleStyleSheet()

    content = """
    COLLEGE HANDBOOK

    Admission Process:
    Students must apply online through the official portal.
    Selection is based on entrance exam and merit list.

    Fee Structure:
    Tuition Fee: 80,000 per year
    Hostel Fee: 50,000 per year
    Exam Fee: 5,000 per semester

    Exam Rules:
    Minimum 75% attendance mandatory.
    No unfair means allowed.

    Placement Statistics:
    95% placement rate.
    Highest package: 18 LPA.
    Average package: 6 LPA.

    Scholarship Details:
    Merit-based scholarships available.
    Government schemes supported.

    Hostel Rules:
    In-time: 9:00 PM.
    Strict anti-ragging policy.

    Academic Calendar:
    Odd Semester: July–December
    Even Semester: January–May

    Contact Details:
    admission@college.edu
    exam@college.edu
    placement@college.edu
    """

    elements.append(Paragraph(content.replace("\n", "<br/>"), styles["Normal"]))
    doc.build(elements)

if __name__ == "__main__":
    generate_pdf()