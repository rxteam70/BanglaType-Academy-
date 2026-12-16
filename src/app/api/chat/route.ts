import { NextRequest, NextResponse } from "next/server";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      message?: string;
      customerName?: string;
    };

    const message = body.message?.trim() || "";
    const customerName = body.customerName || "Customer";
    const apiKey = process.env.OPENAI_API_KEY;

    if (apiKey) {
      const response = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model: "gpt-4o-mini",
          messages: [
            {
              role: "system",
              content:
                "You are a polite, helpful Bangladeshi e-commerce customer support AI assistant. Reply concisely in the user's language (Bangla or English).",
            },
            {
              role: "user",
              content: `Customer (${customerName}) asked: "${message}". Write a helpful reply.`,
            },
          ],
          max_tokens: 150,
        }),
      });

      if (response.ok) {
        const data = (await response.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        const aiText = data.choices?.[0]?.message?.content?.trim();
        if (aiText) {
          return NextResponse.json({ reply: aiText, mode: "openai" });
        }
      }
    }

    const lower = message.toLowerCase();
    let reply = `হ্যালো ${customerName}, আপনার মেসেজের জন্য ধন্যবাদ! আমাদের একজন সাপোর্ট এজেন্ট বা AI অ্যাসিস্ট্যান্ট এখনই আপনাকে সাহায্য করছে। অনুগ্রহ করে প্রোডাক্টের নাম বা অর্ডার আইডি শেয়ার করবেন?`;

    if (lower.includes("price") || lower.includes("দাম") || lower.includes("koto")) {
      reply = `হ্যালো ${customerName}, আমাদের এই প্রোডাক্টটির বর্তমান মূল্য ১,৪৫০ টাকা (ডিসকাউন্ট সহ)। আপনি অর্ডার করতে চাইলে আপনার নাম, ঠিকানা ও মোবাইল নম্বর দিন।`;
    } else if (lower.includes("delivery") || lower.includes("ডেলিভারি") || lower.includes("charge")) {
      reply = `স্যার/ম্যাম, ঢাকা সিটির ভেতরে ডেলিভারি চার্জ ৭০ টাকা (২৪-৪৮ ঘণ্টায় ডেলিভারি) এবং ঢাকার বাইরে ১২০ টাকা (২-৩ দিনের মধ্যে)।`;
    } else if (lower.includes("order") || lower.includes("অর্ডার") || lower.includes("track")) {
      reply = `আপনার অর্ডারটি কনফার্ম ও প্রসেসিং অবস্থায় আছে ${customerName}। খুব দ্রুত কুরিয়ারে হ্যান্ডওভার করা হবে।`;
    }

    return NextResponse.json({ reply, mode: "demo" });
  } catch {
    return NextResponse.json({ error: "Failed to generate reply" }, { status: 500 });
  }
}
