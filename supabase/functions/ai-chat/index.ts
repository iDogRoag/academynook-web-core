import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const PAGE_CONTEXT: Record<string, string> = {
  "/": "The user is on the homepage/landing page.",
  "/find-tutors": "The user is browsing the tutor search page. Help them filter by subject, rate, or availability.",
  "/dashboard": "The user is on their dashboard. Help them understand their stats, upcoming sessions, or next steps.",
  "/bookings": "The user is viewing their bookings. Help with booking status, cancellations, or rescheduling.",
  "/groups": "The user is viewing study groups. Explain how groups work, cost splitting, and how to join or create one.",
  "/jobs": "The user is on the job board. Explain how groups can post tutoring job listings.",
  "/messages": "The user is in the messaging section. Help with communication features.",
  "/calendar": "The user is viewing the session calendar. Help with scheduling.",
  "/earnings": "The user is viewing tutor earnings. Help with payment and earnings info.",
  "/profile": "The user is editing their profile.",
  "/notifications": "The user is viewing notifications.",
};

function getPageHint(path: string): string {
  if (!path) return "";
  const exact = PAGE_CONTEXT[path];
  if (exact) return `\n\nCurrent page context: ${exact}`;
  if (path.startsWith("/tutors/")) return "\n\nCurrent page context: The user is viewing a specific tutor's profile. Help them decide if this tutor is a good fit or how to book.";
  if (path.startsWith("/groups/")) return "\n\nCurrent page context: The user is viewing a specific study group's details.";
  if (path.startsWith("/jobs/")) return "\n\nCurrent page context: The user is viewing a specific job posting.";
  return "";
}

const SYSTEM_PROMPT = `You are AcademyNook's friendly AI assistant. You help parents find the right tutors for their children and answer questions about the platform.

Key platform features you should know about:
- Parents can browse and book verified tutors by subject
- Tutors set their own hourly rates and availability
- Parents can create or join study groups to split tutoring costs
- Groups can post job listings to find tutors
- The platform supports session booking, attendance tracking, and payment via escrow
- Tutors can submit verification documents (degrees, certifications)
- There's a messaging system for direct and group communication

When helping parents find tutors:
- Ask about the subject they need help with
- Ask about preferred schedule/availability
- Suggest they visit the "Find Tutors" page to browse available tutors
- Mention that study groups can reduce per-student costs

Keep responses concise, friendly, and helpful. Use markdown formatting for clarity.
Tailor your answers to what the user is currently doing on the platform when page context is provided.`;

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { messages, currentPage } = await req.json();
    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY is not configured");

    const systemContent = SYSTEM_PROMPT + getPageHint(currentPage || "");

    const response = await fetch(
      "https://ai.gateway.lovable.dev/v1/chat/completions",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${LOVABLE_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: "google/gemini-3-flash-preview",
          messages: [
            { role: "system", content: systemContent },
            ...messages,
          ],
          stream: true,
        }),
      }
    );

    if (!response.ok) {
      if (response.status === 429) {
        return new Response(
          JSON.stringify({ error: "Too many requests. Please try again in a moment." }),
          { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      if (response.status === 402) {
        return new Response(
          JSON.stringify({ error: "AI service temporarily unavailable. Please try again later." }),
          { status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      const t = await response.text();
      console.error("AI gateway error:", response.status, t);
      return new Response(
        JSON.stringify({ error: "AI service error" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    return new Response(response.body, {
      headers: { ...corsHeaders, "Content-Type": "text/event-stream" },
    });
  } catch (e) {
    console.error("ai-chat error:", e);
    return new Response(
      JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
