import Link from "next/link";
import {
  MessageSquare,
  Bot,
  ShoppingBag,
  BarChart3,
  CheckCircle2,
  ArrowRight,
  Sparkles,
  Zap,
  Globe,
} from "lucide-react";

export default function HomePage() {
  return (
    <div className="min-h-screen bg-white text-slate-900">
      <header className="sticky top-0 z-50 border-b border-slate-200 bg-white/80 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white">
              <MessageSquare className="h-5 w-5" />
            </div>
            <span className="text-xl font-bold tracking-tight">
              OmniDesk<span className="text-indigo-600">360</span>
            </span>
          </div>

          <nav className="hidden items-center gap-8 text-sm font-medium text-slate-600 md:flex">
            <a href="#features" className="hover:text-indigo-600">Features</a>
            <a href="#channels" className="hover:text-indigo-600">Channels</a>
            <a href="#pricing" className="hover:text-indigo-600">Pricing</a>
          </nav>

          <div className="flex items-center gap-3">
            <Link
              href="/dashboard"
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700"
            >
              Live Demo Dashboard
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </header>

      <section className="relative overflow-hidden bg-gradient-to-b from-indigo-50/70 to-white py-20 sm:py-28">
        <div className="mx-auto max-w-7xl px-4 text-center sm:px-6 lg:px-8">
          <div className="mx-auto mb-6 inline-flex items-center gap-2 rounded-full border border-indigo-200 bg-indigo-50 px-4 py-1.5 text-sm font-medium text-indigo-700">
            <Sparkles className="h-4 w-4" />
            AI-Powered Omnichannel Support &amp; CRM
          </div>

          <h1 className="mx-auto max-w-4xl text-4xl font-extrabold tracking-tight text-slate-900 sm:text-6xl">
            All Customer Messages &amp; Orders in{" "}
            <span className="text-indigo-600">One Smart Inbox</span>
          </h1>

          <p className="mx-auto mt-6 max-w-2xl text-lg text-slate-600">
            Connect WhatsApp, Facebook Messenger, Instagram, and Website Live Chat. Automate 24/7 replies with AI and manage customer orders directly from your chat panel.
          </p>

          <div className="mt-10 flex flex-wrap items-center justify-center gap-4">
            <Link
              href="/dashboard"
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-6 py-3.5 text-base font-semibold text-white shadow-lg shadow-indigo-200 transition hover:bg-indigo-700"
            >
              Open Unified Inbox Demo
              <ArrowRight className="h-5 w-5" />
            </Link>
            <a
              href="#features"
              className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-6 py-3.5 text-base font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              Explore Features
            </a>
          </div>
        </div>
      </section>

      <section id="channels" className="border-y border-slate-100 bg-slate-50 py-12">
        <div className="mx-auto max-w-7xl px-4 text-center sm:px-6 lg:px-8">
          <p className="text-sm font-semibold uppercase tracking-wider text-slate-500">
            Connect Every Channel Seamlessly
          </p>
          <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
            {[
              { name: "WhatsApp Business", color: "text-emerald-600 bg-emerald-50 border-emerald-200" },
              { name: "Facebook Messenger", color: "text-blue-600 bg-blue-50 border-blue-200" },
              { name: "Instagram DM", color: "text-pink-600 bg-pink-50 border-pink-200" },
              { name: "Website Live Chat", color: "text-indigo-600 bg-indigo-50 border-indigo-200" },
            ].map((ch) => (
              <div
                key={ch.name}
                className={`rounded-xl border px-4 py-4 font-semibold ${ch.color}`}
              >
                {ch.name}
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="features" className="py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="text-center">
            <h2 className="text-3xl font-bold text-slate-900 sm:text-4xl">
              Everything You Need to Scale Support &amp; Sales
            </h2>
            <p className="mt-4 text-slate-600">
              Built for e-commerce brands, agencies, and growing support teams.
            </p>
          </div>

          <div className="mt-14 grid gap-8 md:grid-cols-2 lg:grid-cols-3">
            {[
              {
                icon: Globe,
                title: "Unified Omnichannel Inbox",
                desc: "Reply to WhatsApp, Messenger, Instagram comments/DMs, and Web Chat from a single screen.",
              },
              {
                icon: Bot,
                title: "24/7 AI Chatbot Agent",
                desc: "Auto-answer FAQs about product price, delivery time, and stock with seamless human handover.",
              },
              {
                icon: ShoppingBag,
                title: "In-Chat Order & CRM",
                desc: "View customer history and create new orders right beside the conversation without switching tabs.",
              },
              {
                icon: Zap,
                title: "Smart Agent Routing",
                desc: "Automatically assign incoming chats to available support agents based on department or workload.",
              },
              {
                icon: BarChart3,
                title: "Real-Time Analytics",
                desc: "Track first response time, AI resolution rate, agent performance, and sales conversions.",
              },
              {
                icon: MessageSquare,
                title: "Canned Responses",
                desc: "Save frequently used Bangla & English templates for 1-click super-fast customer replies.",
              },
            ].map((item) => (
              <div
                key={item.title}
                className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:shadow-md"
              >
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                  <item.icon className="h-6 w-6" />
                </div>
                <h3 className="mt-4 text-lg font-bold text-slate-900">{item.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="pricing" className="bg-slate-50 py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="text-center">
            <h2 className="text-3xl font-bold text-slate-900">Simple, Transparent Pricing</h2>
            <p className="mt-3 text-slate-600">Start free and scale as your business grows.</p>
          </div>

          <div className="mt-12 grid gap-8 md:grid-cols-3">
            {[
              {
                name: "Starter",
                price: "৳1,500",
                period: "/month",
                features: ["2 Channels Connected", "2 Team Agents", "1,000 AI Replies/mo", "Basic CRM"],
                highlight: false,
              },
              {
                name: "Growth",
                price: "৳3,500",
                period: "/month",
                features: ["All 4 Channels Connected", "10 Team Agents", "10,000 AI Replies/mo", "In-Chat Order Management"],
                highlight: true,
              },
              {
                name: "Enterprise",
                price: "Custom",
                period: "",
                features: ["Unlimited Channels", "Unlimited Agents", "Custom AI Training", "Dedicated Support & API"],
                highlight: false,
              },
            ].map((plan) => (
              <div
                key={plan.name}
                className={`rounded-2xl p-8 ${
                  plan.highlight
                    ? "border-2 border-indigo-600 bg-white shadow-xl"
                    : "border border-slate-200 bg-white shadow-sm"
                }`}
              >
                <h3 className="text-lg font-bold text-slate-900">{plan.name}</h3>
                <div className="mt-4 flex items-baseline gap-1">
                  <span className="text-4xl font-extrabold">{plan.price}</span>
                  <span className="text-sm text-slate-500">{plan.period}</span>
                </div>
                <ul className="mt-6 space-y-3 text-sm text-slate-600">
                  {plan.features.map((f) => (
                    <li key={f} className="flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 text-indigo-600" />
                      {f}
                    </li>
                  ))}
                </ul>
                <Link
                  href="/dashboard"
                  className={`mt-8 block w-full rounded-xl py-3 text-center text-sm font-semibold transition ${
                    plan.highlight
                      ? "bg-indigo-600 text-white hover:bg-indigo-700"
                      : "bg-slate-100 text-slate-800 hover:bg-slate-200"
                  }`}
                >
                  Try Live Demo
                </Link>
              </div>
            ))}
          </div>
        </div>
      </section>

      <footer className="border-t border-slate-200 bg-white py-8 text-center text-sm text-slate-500">
        © {new Date().getFullYear()} OmniDesk360. Built with Next.js &amp; Ready for Vercel.
      </footer>
    </div>
  );
}