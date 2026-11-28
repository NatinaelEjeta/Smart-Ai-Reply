// Mailer interface with two drivers:
//  - console (dev): prints the email content to the server log. Because no real
//    email is delivered in dev, routes may additionally surface the one-time token
//    in the API response — ONLY when MAIL_DRIVER === "console".
//  - resend (production): Resend REST API (approved answer #3).
// Nothing else may send email.

export interface Mailer {
  sendVerificationEmail(to: string, token: string): Promise<void>;
  sendPasswordResetEmail(to: string, token: string): Promise<void>;
}

export function appUrl(): string {
  return process.env.APP_URL ?? process.env.NEXTAUTH_URL ?? "http://localhost:3000";
}

const verifyLink = (token: string) => `${appUrl()}/?verify=${encodeURIComponent(token)}`;
const resetLink = (token: string) => `${appUrl()}/?reset=${encodeURIComponent(token)}`;

class ConsoleMailer implements Mailer {
  async sendVerificationEmail(to: string, token: string): Promise<void> {
    console.log(`[mail:console] Verification email to ${to}: ${verifyLink(token)}`);
  }
  async sendPasswordResetEmail(to: string, token: string): Promise<void> {
    console.log(`[mail:console] Password reset email to ${to}: ${resetLink(token)}`);
  }
}

class ResendMailer implements Mailer {
  private async send(to: string, subject: string, html: string): Promise<void> {
    const apiKey = process.env.RESEND_API_KEY;
    if (!apiKey) throw new Error("RESEND_API_KEY is not configured");
    const from = process.env.MAIL_FROM ?? "ReplyMate <onboarding@resend.dev>";
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ from, to, subject, html }),
    });
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      // Log without leaking the API key or full body.
      console.error(`[mail:resend] send failed status=${res.status}`);
      throw new Error(`Resend send failed (${res.status}) ${body.slice(0, 200)}`);
    }
  }
  async sendVerificationEmail(to: string, token: string): Promise<void> {
    await this.send(
      to,
      "Verify your ReplyMate email",
      `<p>Welcome to ReplyMate AI.</p><p><a href="${verifyLink(token)}">Verify your email</a></p><p>This link expires in 24 hours.</p>`
    );
  }
  async sendPasswordResetEmail(to: string, token: string): Promise<void> {
    await this.send(
      to,
      "Reset your ReplyMate password",
      `<p><a href="${resetLink(token)}">Reset your password</a></p><p>This link expires in 1 hour. If you did not request it, ignore this email.</p>`
    );
  }
}

export function getMailer(): Mailer {
  const driver = process.env.MAIL_DRIVER ?? "console";
  if (driver === "resend") return new ResendMailer();
  if (process.env.NODE_ENV === "production") {
    throw new Error("MAIL_DRIVER must be resend in production");
  }
  return new ConsoleMailer();
}

// Dev-only affordance: expose one-time tokens in API responses when no real
// mail delivery is configured. Never true when MAIL_DRIVER=resend.
export function isDevMail(): boolean {
  return process.env.NODE_ENV !== "production" && (process.env.MAIL_DRIVER ?? "console") === "console";
}
