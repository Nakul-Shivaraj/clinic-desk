"""Labelled example messages for the intent router (written by hand, plus simple variations).

Routed intents (answered without Gemini): hours, doctors, contact, greeting, thanks, faq.
Everything else goes to the AI: book, change (reschedule/cancel), medical, other.
The non-routed intents matter too: they teach the model what NOT to answer itself,
e.g. "Book Dr Vikram on Friday" is a booking, not a question about doctors.
"""

EXAMPLES: dict[str, list[str]] = {
    "hours": [
        "Is the clinic open on Monday?", "what time do you open on weekdays", "When do you open on Saturday morning?", "Do you close for lunch?", "how long are you open today", "is it open right now", "What are Saturday hours?", "Sunday open?", "timing kya hai", "clinic time", "are you open late", "what time is the clinic closing", "open tomorrow?", "will the clinic be open on Friday", "weekday timings", "when are you closed", "What are your opening and closing times?", "When can I visit the clinic?", "is the clinic working today",
        "What are your timings?", "What time do you open?", "When do you close today?",
        "Are you open on Sunday?", "Is the clinic open on Saturday?", "What are the clinic hours?",
        "Opening hours please", "till what time are you open", "are you open now",
        "what time does the clinic close on saturday", "when does the clinic open tomorrow",
        "Are you open on weekends?", "clinic timings", "Do you work on Sundays?",
        "what are your working hours", "is the clinic open today", "timings on saturday?",
        "until when is the clinic open", "what days are you open", "hours of operation",
        "Are you closed on Sunday?", "what time do you start in the morning",
        "how late are you open in the evening", "open on public holidays?", "evening timings",
        "Morning hours of the clinic?", "clinic open hours on weekdays",
    ],
    "doctors": [
        "What is Dr Anita's fee?", "how much for the skin doctor", "child doctor fee", "Who is the general physician?", "Do you have a dermatologist?", "which doctors work on Saturday", "Is there a lady doctor?", "how many doctors are there", "fee for Dr Vikram Shetty", "price of consultation", "what are the doctor charges", "When does Dr Meera sit?", "Dr Vikram days", "which doctor is available on Monday", "names of the doctors", "cost of seeing a doctor", "Is Dr Anita available on Saturday?", "what's the fee", "doctors list with fees", "which specialist for children",
        "Which doctors are available?", "Who are your doctors?", "How much is the consultation fee?",
        "What is the fee for Dr Anita?", "How much does Dr Vikram charge?", "Do you have a child specialist?",
        "Which doctor is a dermatologist?", "Is there a skin doctor?", "Do you have a pediatrician?",
        "What does Dr Meera charge?", "consultation charges", "fees for the general physician",
        "Which days does Dr Meera work?", "When is Dr Vikram available?", "Dr Anita timings",
        "list of doctors", "what specialists do you have", "Who should I see for skin problems?",
        "Is there a doctor for kids?", "how much do you charge for a visit", "doctor fees please",
        "What days is Dr Anita in?", "Is Dr Vikram in on Tuesday?", "Does Dr Meera work on weekends?",
        "Which doctor sees children?", "general physician fee", "dermatologist charges",
    ],
    "contact": [
        "where exactly is sunrise family clinic", "address please", "How do I get there?", "what's the clinic address", "Give me the clinic's phone number", "Which road is the clinic on?", "Is there a map?", "Can you share the location?", "phone number of reception", "how to contact reception", "nearest metro to the clinic", "pin code of the clinic",
        "Where is the clinic?", "What is your address?", "clinic location please", "How do I reach you?",
        "What is the clinic phone number?", "Can I call the clinic?", "Where are you located?",
        "directions to the clinic", "address and phone number", "Which area is the clinic in?",
        "Is it in Jayanagar?", "contact number", "how can I contact the clinic", "landmark near the clinic",
        "send me the address", "clinic phone", "what's your number", "location of sunrise clinic",
    ],
    "greeting": [
        "yo", "hello there", "good night", "hi clinic", "hey, can you help?", "hello, is this the clinic?", "hi!", "Hey Sunrise",
        "hi", "hello", "hey", "good morning", "good evening", "hi there", "hello doctor",
        "namaste", "hey there", "good afternoon", "hii", "hello?", "anyone there?", "hi, I need help",
    ],
    "thanks": [
        "thank u", "many thanks", "ok great", "alright thanks", "noted, thanks", "thanks, that helps", "see you", "goodbye", "ok cool",
        "thank you", "thanks", "thanks a lot", "thank you so much", "ok thanks", "great, thanks",
        "that's all, thanks", "thx", "ty", "cool thanks", "okay thank you", "perfect, thank you",
        "thanks for the help", "got it, thanks", "awesome thanks", "bye", "ok bye", "that's all",
    ],
    "faq": [
        "Is there a pharmacy nearby?", "Do you take Paytm or Google Pay?", "do you accept credit cards", "Is parking free?", "Can my mother come in a wheelchair?", "Do you give a bill for insurance?", "Do I need an ID?", "What documents should I bring?", "Do doctors speak Hindi?", "Does anyone speak Tamil?", "Do you have X-ray?", "Is there a waiting area?", "What qualifications does Dr Anita have?", "Is Dr Vikram experienced?", "background of Dr Meera", "Can I come without an appointment?", "Do you treat emergencies?", "Where do I get blood tests done?", "Is there a washroom?", "can I park my bike",
        "Is there parking?", "Where can I park my car?", "Do you accept UPI?", "Can I pay by card?",
        "How can I pay?", "Do you take cashless insurance?", "Do you accept health insurance?",
        "What should I bring to my appointment?", "How early should I come?", "Is the clinic wheelchair accessible?",
        "Which languages do the doctors speak?", "Does Dr Meera speak Tamil?", "Do you do blood tests?",
        "Can I walk in without booking?", "Do you handle emergencies?", "Tell me about Dr Anita",
        "How experienced is Dr Vikram?", "What qualifications does Dr Meera have?", "Is there a lift or ramp?",
        "Do you have a lab?", "can I pay cash", "two wheeler parking available?", "Do I need to bring my old reports?",
        "Do you speak Kannada?", "Is insurance accepted?", "walk-in allowed?", "background of the child doctor",
        "what happens if I am late", "Do you collect samples for tests?",
    ],
    "book": [
        "I want to see Dr Anita", "need an appointment", "book a slot", "can you book me", "book for my daughter", "earliest appointment please", "any free slot tomorrow?", "book 4 pm with Dr Meera", "I'd like an appointment next week", "please book Dr Vikram for Monday", "slot with the skin doctor on Tuesday", "I want to come in today", "Ravi Kumar, 9876543210", "yes book it", "Saturday morning please", "the first one", "evening slot please",
        "I want to book an appointment", "Book Dr Anita tomorrow", "Can I see Dr Vikram on Friday?",
        "Book me with the skin doctor", "I need an appointment with Dr Meera on Thursday",
        "Book Dr Anita at 10 am", "Any slot today with Dr Anita?", "Schedule a visit for my son",
        "Can I get an appointment this evening?", "book the child doctor for Saturday morning",
        "I'd like to see a doctor tomorrow", "Is 9:15 available with Dr Anita?", "Book me in",
        "make an appointment", "Can you fix an appointment for my mother?", "next available slot with Dr Vikram",
        "Book Dr. Vikram", "I want to consult Dr Meera", "appointment for tomorrow morning",
        "My child has a fever, can I book Dr Vikram?", "book the earliest slot", "I need to see the dermatologist",
        "Asha Rao, 98450 12345", "my name is Ravi and my number is 9845012345", "10:30 please",
        "the 3rd one please", "tomorrow at 5 pm", "asha@example.com", "Friday 11 am works",
    ],
    "change": [
        "I want to change the time", "please move my booking", "cancel my visit tomorrow", "I won't be able to come", "change the doctor for my booking", "can I cancel?", "delete my appointment", "I need to reschedule to Monday", "my booking code is K7M4QX, cancel it", "forgot my booking code",
        "I want to cancel my booking", "Cancel my appointment", "Can I reschedule?", "Move my appointment to Friday",
        "I need to change my appointment time", "Please cancel booking K7M-4QX", "reschedule my visit",
        "I can't come tomorrow, change it", "cancel it", "change my booking to the evening",
        "I want to end my booking", "postpone my appointment", "shift my appointment to next week",
        "I accidentally booked the wrong day", "cancel booking P3R-8ZT, phone 9000000002", "I lost my booking code",
    ],
    "medical": [
        "I have chest congestion, which syrup?", "what tablet for cold", "is 101 fever high for a child", "how to treat acne", "my sugar is 250 what should I do", "is it normal to have back pain", "can I drink alcohol with antibiotics", "what is a good diet for diabetes", "should I worry about this mole", "my report says low hemoglobin",
        "What medicine should I take for fever?", "Is a blood sugar of 180 dangerous?", "What dose of paracetamol for a child?",
        "I have a headache, what should I do?", "Is this rash serious?", "Can I take ibuprofen with BP tablets?",
        "Should I stop my antibiotics?", "What should I eat for high cholesterol?", "my stomach hurts what to take",
        "Is my BP of 150 high?", "which antibiotic is good for a sore throat", "how to reduce fever at home",
        "Are my test results normal?", "how many tablets can I take", "is it safe to take this medicine in pregnancy",
    ],
    "other": [
        "Who made you?", "what can you do", "are you human?", "I want to talk to the owner", "this is useless", "Do you have jobs?", "Can you order food?", "what's 2+2", "sing a song", "I have a complaint about the staff", "Do you sell medicines at the clinic?", "can I get my vaccination certificate", "how old are you", "what is AI", "can you call me", "I'm unhappy with my last visit", "who is the owner",
        "Can I speak to a real person?", "I want to complain", "Who built this?", "What's the weather today?",
        "Tell me a joke", "Can you help me with my homework?", "I need a job at the clinic",
        "My last visit was very bad", "Can someone call me back?", "Do you sell medicines?",
        "Are you a robot?", "What is your name?", "Can I bring my dog?", "I need a medical certificate",
        "Can you send my prescription?", "Is Dr Anita married?",
    ],
}

ROUTED = {"hours", "doctors", "contact", "greeting", "thanks", "faq"}


def dataset() -> tuple[list[str], list[str]]:
    texts, labels = [], []
    for intent, examples in EXAMPLES.items():
        for e in examples:
            # A few cheap variations, so casing and punctuation don't matter.
            for v in {e, e.lower(), e.rstrip("?.!"), e.capitalize()}:
                texts.append(v)
                labels.append(intent)
    return texts, labels
