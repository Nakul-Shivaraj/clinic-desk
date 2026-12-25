"""Labelled call-back reasons (what patients type, or what the chat writes when it asks
staff to call back). Used to train the call-back sorting model."""

EXAMPLES: dict[str, list[str]] = {
    "medical": [
        "Patient asked whether to increase the dose", "Has a question about how to take the tablets", "Asked about pain after the injection", "Wants to discuss lab report with Dr Anita", "Asked about allergy to a medicine", "Wants to know if cough syrup is okay for a baby", "Doctor to call about thyroid results", "Asked about missed doses", "Has symptoms and wants the doctor's advice", "Question about the cream prescribed",
        "Question about my medicine", "Wants to ask the doctor about a medicine", "Asked about the dose for her child",
        "Has questions about blood test results", "Wants the doctor to look at his report", "Asked if the rash is serious",
        "Question about side effects of tablets", "Can the doctor call about my sugar levels", "Asked about fever medicine",
        "Wants advice on diet after the visit", "Needs to ask the doctor about antibiotics", "Question about my child's vaccination",
        "Wants to know if she should continue the syrup", "Asked about BP readings at home", "Doctor please call about my scan",
        "Medical question, told to ask the doctor", "Has a question about the prescription dosage", "Worried about stomach pain after medicine",
        "Wants the doctor's opinion on test values", "Asked if it is safe to take two medicines together",
        "Question about pregnancy and medicines", "Skin cream causing irritation, wants doctor to call",
    ],
    "complaint": [
        "Not satisfied with treatment explanation", "Waiting room was dirty", "Upset that nobody called back yesterday", "Bad experience with billing staff", "Wants to report rude behaviour", "Kept waiting for two hours", "The clinic gave wrong information", "Disappointed, will not come again", "Complaint about noise in the waiting area",
        "Unhappy with the long waiting time", "Complaint about rude staff at reception", "Wants to complain about the last visit",
        "Waited one hour past appointment time", "Not happy with the doctor's behaviour", "Complaint about cleanliness",
        "Was charged wrongly and is upset", "The receptionist was not helpful", "Booking was lost and nobody told me",
        "Wants to speak to the manager about bad service", "Very disappointed with the clinic", "Staff did not pick up the phone all day",
        "Angry that appointment was cancelled without notice", "Unhappy with how the chat handled my request",
        "Feedback: the waiting area was too crowded", "Wants to file a complaint", "The doctor was late again",
        "Treated badly at the front desk", "Complaint about parking attendant",
    ],
    "change": [
        "Wants to cancel, feeling better now", "Please change my booking to 5 pm", "Need to cancel due to work", "Can my appointment be moved to the afternoon", "Wants to cancel his daughter's visit", "Reschedule after the holidays", "Wants another day for the follow-up", "Needs to change the booking to next Monday", "Cancel and rebook with another doctor",
        "Wants to reschedule to next week", "Needs to cancel tomorrow's appointment", "Can't come on Friday, please move it",
        "Wants to change the time to the evening", "Cancel my booking please", "Wants to shift appointment to Saturday",
        "Change doctor for my booking", "Running late, can I come at a later slot", "Postpone my visit by two days",
        "Need to move my son's appointment", "Please cancel, I am travelling", "Wants an earlier time on the same day",
        "Asked to change the date of the appointment", "Could not cancel online, please cancel it", "Reschedule because of exams",
        "Wants to swap appointment with her husband's", "Move my booking from Monday to Wednesday",
    ],
    "booking": [
        "Wants an appointment for tomorrow morning", "No time slots visible for Thursday", "Wants to book but has no email", "Asking for a slot for a senior citizen", "Wants to see a doctor today if possible", "Booking help for twins", "Wants to book a check-up", "Wants the next available appointment", "Wants to book with the pediatrician",
        "Couldn't book online, wants help booking", "Wants an appointment but no slots show", "Needs help booking for her mother",
        "Asking if there is any slot today", "Wants to book for three family members", "Is Dr Vikram free this week, wants to book",
        "Wants a home visit appointment", "Needs an appointment urgently this week", "Website not working, please book for me",
        "Wants to book a follow-up visit", "Elderly patient, cannot use the website, please book", "Wants the earliest slot with the skin doctor",
        "Asking to join a waiting list for Saturday", "Wants a regular weekly appointment", "Please book me with Dr Anita",
        "Needs a slot after 6 pm", "Booking for a new patient",
    ],
    "records": [
        "Wants a duplicate bill", "Needs prescription copy on email", "Code expired, needs a new booking code", "Wants records transferred to another hospital", "Wants to correct the name on the booking", "Needs a discharge summary", "Never got the booking confirmation", "Wants proof of visit for work", "Wants to change the email on file",
        "Lost my booking code", "Did not get the confirmation email", "Needs a copy of the prescription",
        "Wants a medical certificate for office", "Needs the bill copy for insurance claim", "Forgot booking code and phone number used",
        "Wants old reports sent by email", "Needs a fitness certificate", "Did not receive the email code", "Wants the visit summary",
        "Needs a leave certificate for school", "Email code not arriving", "Wants to update phone number on booking",
        "Needs a letter for the employer", "Lost the receipt from last visit", "Wants vaccination records",
    ],
    "billing": [
        "Asked if the fee is refundable", "Wants to pay by credit card", "Overcharged last time", "Wants an itemised bill", "Asked about consultation price for follow-up", "Does insurance cover the visit", "Paid online by mistake, wants money back", "Wants to know if UPI or cash is accepted", "Asked about payment receipt",
        "Question about the consultation fee", "Can I pay by UPI", "Wants a refund for cancelled visit", "Asked about insurance claim process",
        "Was charged twice, check payment", "Does the fee include follow-up", "Wants to know the total cost", "Asking about cashless insurance",
        "Payment failed at the clinic", "Wants a GST invoice", "How much for the child specialist", "Asked about discounts for seniors",
        "Wants to pay in advance", "Card machine did not work last time", "Fee difference between doctors",
    ],
    "other": [
        "Wants to know if the clinic is open on Diwali", "Asked where to park a bike", "Wants to send a thank you note", "Media enquiry", "Wants the clinic's location on maps", "Asked about the waiting area facilities", "Wants to know if there is a pharmacy", "Volunteer wants to help", "Asked about the clinic's website",
        "Wants to know if there is parking", "Asking for directions to the clinic", "Wants to know clinic timings on holidays",
        "Asked if the clinic is wheelchair accessible", "Looking for a job at the clinic", "Supplier wants to talk to the manager",
        "Asked which languages the doctors speak", "Wants to know about health camps", "Partnership enquiry", "Wants the clinic's email address",
        "General enquiry", "Asked if pets are allowed", "Student project, wants to interview the doctor", "Wants to donate equipment",
        "Asking about the lab nearby", "Wants to visit with a friend",
    ],
}

LABELS = {
    "medical": "Question for the doctor",
    "complaint": "Complaint",
    "change": "Change or cancel",
    "booking": "Booking help",
    "records": "Records or code",
    "billing": "Payment",
    "other": "Other",
}

# Reception works through call-backs in this order.
PRIORITY = ["medical", "complaint", "change", "booking", "records", "billing", "other"]
