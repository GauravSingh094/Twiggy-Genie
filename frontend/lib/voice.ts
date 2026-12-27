// Speech to text in the browser. The words go into the message box: the user can edit them, then press Send.
export function startListening(heard: (t: string) => void, problem: (msg: string) => void, ended: () => void) {
  const Speech = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
  const ear = new Speech();
  ear.lang = "en-IN";
  ear.onresult = (e: any) => heard(e.results[0][0].transcript);
  ear.onerror = (e: any) => problem(e.error === "not-allowed" ? "The microphone is blocked. You can type instead." : "I didn't hear that. Try again or type.");
  ear.onend = ended;
  try { ear.start(); } catch { ended(); }
}
