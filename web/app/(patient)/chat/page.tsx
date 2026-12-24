import { Band } from "@/components/patient/Band";
import { ChatBox } from "./ChatBox";

export default function ChatPage() {
  return (
    <>
      <Band title="Chat with us" sub="Book, change or cancel, or ask about hours, doctors and fees." />
      <main className="patient-main">
        <ChatBox />
      </main>
    </>
  );
}
