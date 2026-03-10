import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { mkdirSync, writeFileSync, copyFileSync } from "node:fs";

const guides = [
  [
    "student-services",
    "Student Services",
    [
      [
        "Library services",
        [
          [
            "Opening hours",
            "The main library is open Monday to Friday from 8 AM to 10 PM and Saturday from 9 AM to 6 PM. It is closed on Sundays.",
          ],
          [
            "Borrowing books",
            "Undergraduate students may borrow up to five books at a time for 14 days. Renew a book once through the library portal unless another reader has reserved it.",
          ],
          [
            "Group study rooms",
            "Reserve a study room through the library portal up to seven days in advance. Each booking lasts up to two hours.",
          ],
        ],
      ],
      [
        "Living on campus",
        [
          [
            "Hostel applications",
            "Apply for accommodation through the student portal after admission. Upload your admission letter and a photo ID. Room assignments appear in the housing tab.",
          ],
          [
            "Residence guidelines",
            "Residents must return to the hostel by 9 PM. Overnight leave requires written approval from the warden. Visitors must sign in at reception.",
          ],
          [
            "Lost ID cards",
            "Report a missing student card to the service desk. Bring a photo ID to request a replacement.",
          ],
        ],
      ],
      [
        "Careers and support",
        [
          [
            "Placement registration",
            "Sign in to the careers portal and upload a resume and current transcript to register for placement drives. Application deadlines vary by employer.",
          ],
          [
            "Career advising",
            "Career advisers offer mock interviews and resume reviews on Wednesdays from 2 PM to 5 PM. Book an appointment in the careers portal.",
          ],
          [
            "IT support",
            "For help with campus Wi-Fi, visit the IT desk in the student centre with your student ID and device.",
          ],
        ],
      ],
    ],
  ],
  [
    "academic-guide",
    "Academic Guide",
    [
      [
        "Exams and attendance",
        [
          [
            "Exam eligibility",
            "Students need at least 75% attendance to sit for exams. Check your attendance in the student portal before exam registration.",
          ],
          [
            "Exam day",
            "Bring your student ID and hall ticket. Arrive 30 minutes before the exam starts. Phones and smart watches must stay outside the exam room.",
          ],
          [
            "Grade review",
            "Submit a grade review request through the academic portal within seven working days of the results being published.",
          ],
        ],
      ],
      [
        "Financial aid",
        [
          [
            "Scholarship applications",
            "Apply for a scholarship through the financial aid portal. Submit your latest transcript, proof of enrolment and a completed application form.",
          ],
          [
            "Merit awards",
            "Merit scholarships are offered to eligible students based on academic performance. The scholarship committee reviews applications each semester.",
          ],
          [
            "Government schemes",
            "Students applying for government scholarships should check the relevant scheme for eligibility and submit an income certificate if required.",
          ],
        ],
      ],
      [
        "Course registration",
        [
          [
            "Choosing electives",
            "Select electives in the academic portal during registration week. Your faculty adviser must approve the final course list.",
          ],
          [
            "Add or drop a course",
            "Students can add or drop a course during the first two weeks of a semester with adviser approval.",
          ],
          [
            "Transcripts",
            "Request an official transcript from the registrar through the student portal. Allow five working days for processing.",
          ],
        ],
      ],
    ],
  ],
];
export async function samples() {
  mkdirSync("public/examples", { recursive: true });
  copyFileSync(
    "../backend/college_handbook.pdf",
    "public/examples/handbook.pdf",
  );
  for (const [slug, title, pages] of guides) {
    const pdf = await PDFDocument.create();
    pdf.setCreationDate(new Date("2026-01-01T00:00:00Z"));
    pdf.setModificationDate(new Date("2026-01-01T00:00:00Z"));
    const body = await pdf.embedFont(StandardFonts.Helvetica);
    const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
    for (const [i, [section, paras]] of pages.entries()) {
      const page = pdf.addPage([600, 785]);
      const ink = rgb(0.12, 0.13, 0.24),
        purple = rgb(0.34, 0.24, 0.78);
      function text(str, y, size, font = body, color = ink) {
        page.drawText(str, { x: 48, y, size, font, color });
      }
      page.drawRectangle({
        x: 0,
        y: 648,
        width: 600,
        height: 137,
        color: rgb(0.95, 0.94, 1),
      });
      text("CampusIQ    /    " + title.toUpperCase(), 730, 12, bold, purple);
      text(section, 680, 29, bold);
      paras.forEach(([name, content], index) => {
        let y = 587 - index * 163;
        text(name, y, 17, bold, purple);
        let line = "";
        for (const word of content.split(" ")) {
          if (body.widthOfTextAtSize(line + " " + word, 14) > 497) {
            text(line, (y -= 24), 14);
            line = "";
          }
          line += (line ? " " : "") + word;
        }
        text(line, y - 24, 14);
      });
      text(
        "Illustrative campus policies    /    Sample document                                      " +
          (i + 1) +
          " of " +
          pages.length,
        45,
        11,
        body,
        purple,
      );
    }
    writeFileSync("public/examples/" + slug + ".pdf", await pdf.save());
  }
}
