// Tiny fetch helper for client components.
export type ApiResult<T> = { ok: true; data: T } | { ok: false; status: number; error: string; code?: string };

export async function callApi<T>(url: string, body?: unknown): Promise<ApiResult<T>> {
  try {
    const res = await fetch(url, {
      method: body === undefined ? "GET" : "POST",
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, status: res.status, error: data.error ?? "Something went wrong.", code: data.code };
    return { ok: true, data: data as T };
  } catch {
    return { ok: false, status: 0, error: "Network problem. Check your internet and try again." };
  }
}

/** Shape returned by the public booking routes. Dates arrive as ISO strings. */
export type PublicBooking = {
  bookingCode: string;
  status: "booked" | "cancelled";
  patientName: string;
  startsAt: string;
  endsAt: string;
  doctorId: number;
  doctorName: string;
  specialty: string;
  feeInr: number;
};

export type SlotDTO = { startsAt: string; endsAt: string };
