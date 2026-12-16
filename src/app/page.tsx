import { redirect } from "next/navigation";

export default function HomePage() {
  // সরাসরি ড্যাশবোর্ড বা লগইনে পাঠাতে চাইলে:
  redirect("/login"); // অথবা "/dashboard"
}
