/**
 * Cal.com API v2 Wrapper
 *
 * Handles fetching available slots and booking meetings.
 * Requires CALCOM_API_KEY and CALCOM_EVENT_TYPE_ID in .env.local.
 */

const CALCOM_BASE = "https://api.cal.com/v2";

function getHeaders() {
  return {
    Authorization: `Bearer ${process.env.CALCOM_API_KEY}`,
    "Content-Type": "application/json",
    "cal-api-version": "2024-08-13",
  };
}

export interface CalSlot {
  time: string; // ISO 8601
}

export interface CalBookingResult {
  id: number;
  uid: string;
  title: string;
  startTime: string;
  endTime: string;
  attendees: Array<{ name: string; email: string }>;
}

/**
 * Fetch available time slots for the next N days.
 */
export async function getAvailableSlots(
  daysAhead = 7
): Promise<CalSlot[]> {
  if (!process.env.CALCOM_API_KEY || !process.env.CALCOM_EVENT_TYPE_ID) {
    console.warn("Cal.com credentials not configured — returning empty slots.");
    return [];
  }

  const startTime = new Date().toISOString();
  const endDate = new Date();
  endDate.setDate(endDate.getDate() + daysAhead);
  const endTime = endDate.toISOString();

  const url = new URL(`${CALCOM_BASE}/slots`);
  url.searchParams.set("eventTypeId", process.env.CALCOM_EVENT_TYPE_ID);
  url.searchParams.set("start", startTime);
  url.searchParams.set("end", endTime);
  url.searchParams.set("timeZone", "Asia/Kolkata");

  const res = await fetch(url.toString(), {
    headers: { ...getHeaders(), "cal-api-version": "2024-09-04" }, // slots and bookings use different versions
  });

  if (!res.ok) {
    console.error("Cal.com slots error:", res.status, await res.text());
    return [];
  }

  const data = await res.json();
  // data.data maps each date to its slots: { "2026-01-05": [{ start: "..." }] }
  const slotsByDay: Record<string, Array<{ start: string } | string>> = data?.data ?? {};

  // Limit to 8 slots per day so later days are still included
  const limitedSlots: CalSlot[] = [];
  for (const daySlots of Object.values(slotsByDay)) {
    if (Array.isArray(daySlots)) {
      limitedSlots.push(...daySlots.slice(0, 8).map((s) => ({ time: typeof s === "string" ? s : s.start })));
    }
  }
  return limitedSlots.slice(0, 70); // Return max 70 slots
}

/**
 * Book a meeting on Cal.com.
 */
export async function bookMeeting(params: {
  startTime: string;
  name: string;
  email: string;
  notes?: string;
}): Promise<CalBookingResult | null> {
  if (!process.env.CALCOM_API_KEY || !process.env.CALCOM_EVENT_TYPE_ID) {
    console.warn("Cal.com credentials not configured — cannot book.");
    return null;
  }

  const res = await fetch(`${CALCOM_BASE}/bookings`, {
    method: "POST",
    headers: getHeaders(),
    body: JSON.stringify({
      eventTypeId: Number(process.env.CALCOM_EVENT_TYPE_ID),
      start: params.startTime,
      attendee: {
        name: params.name,
        email: params.email,
        timeZone: "Asia/Kolkata",
      },
      metadata: {
        notes: params.notes ?? "Booked via Harshita's AI Persona",
      },
    }),
  });

  const responseText = await res.text();
  console.log("[Cal.com booking raw response]:", res.status, responseText);

  let data: any;
  try {
    data = JSON.parse(responseText);
  } catch {
    console.error("Cal.com booking: invalid JSON response");
    return null;
  }

  // Cal.com v2 returns { status: "success", data: {...} } on success
  // and { status: "error", error: {...} } on failure
  if (data?.status !== "success") {
    console.error("Cal.com booking failed:", JSON.stringify(data));
    return null;
  }

  const booking = data?.data ?? null;
  if (!booking?.uid && !booking?.id) {
    console.error("Cal.com booking: no uid/id in response:", JSON.stringify(data));
    return null;
  }

  return booking;
}
