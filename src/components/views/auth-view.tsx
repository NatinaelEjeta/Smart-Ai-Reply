"use client";

// Auth view: sign in / sign up / forgot / reset / verify — one isolated component
// (liftable to real routes). Dev mail mode surfaces one-time tokens inline; in
// production (MAIL_DRIVER=resend) those tokens are never present in responses.

import { useState } from "react";
import { signIn, useSession } from "next-auth/react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { ArrowLeft, Info, Loader2, MailCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { BrandLogo } from "@/components/app/brand-logo";
import { useToast } from "@/hooks/use-toast";
import { ApiClientError, apiFetch, postJson } from "@/lib/api-client";
import { useAppView } from "@/stores/app-view";
import {
  loginSchema,
  registerSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
} from "@/lib/validation/schemas";

type LoginInput = z.infer<typeof loginSchema>;
type RegisterInput = z.infer<typeof registerSchema>;
type ForgotInput = z.infer<typeof forgotPasswordSchema>;
type ResetInput = z.infer<typeof resetPasswordSchema>;

function BackToSignIn() {
  const goAuth = useAppView((s) => s.goAuth);
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      className="-ml-2"
      onClick={() => goAuth("signin")}
    >
      <ArrowLeft className="size-4" aria-hidden /> Back to sign in
    </Button>
  );
}

function SignInForm() {
  const goAuth = useAppView((s) => s.goAuth);
  const goApp = useAppView((s) => s.goApp);
  const { update } = useSession();
  const { toast } = useToast();
  const [submitting, setSubmitting] = useState(false);

  const form = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });

  const onSubmit = async (values: LoginInput) => {
    setSubmitting(true);
    try {
      const res = await signIn("credentials", { ...values, redirect: false });
      if (res?.error) {
        toast({
          variant: "destructive",
          title: "Sign in failed",
          description: "Invalid credentials, an unverified email, or a deleted account.",
        });
        return;
      }
      await update();
      goApp("overview");
    } catch {
      toast({
        variant: "destructive",
        title: "Sign in failed",
        description: "Please try again.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
      <div className="space-y-2">
        <Label htmlFor="signin-email">Email</Label>
        <Input
          id="signin-email"
          type="email"
          autoComplete="email"
          placeholder="you@company.com"
          {...form.register("email")}
        />
        {form.formState.errors.email && (
          <p className="text-sm text-destructive">{form.formState.errors.email.message}</p>
        )}
      </div>
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <Label htmlFor="signin-password">Password</Label>
          <button
            type="button"
            className="text-xs text-muted-foreground underline-offset-4 hover:underline"
            onClick={() => goAuth("forgot")}
          >
            Forgot password?
          </button>
        </div>
        <Input
          id="signin-password"
          type="password"
          autoComplete="current-password"
          {...form.register("password")}
        />
        {form.formState.errors.password && (
          <p className="text-sm text-destructive">{form.formState.errors.password.message}</p>
        )}
      </div>
      <Button type="submit" className="w-full min-h-[44px]" disabled={submitting}>
        {submitting && <Loader2 className="size-4 animate-spin" aria-hidden />}
        Sign in
      </Button>
      <p className="text-center text-sm text-muted-foreground">
        New here?{" "}
        <button
          type="button"
          className="font-medium text-foreground underline-offset-4 hover:underline"
          onClick={() => goAuth("signup")}
        >
          Create an account
        </button>
      </p>
    </form>
  );
}

function SignUpForm() {
  const goAuth = useAppView((s) => s.goAuth);
  const { toast } = useToast();
  const [submitting, setSubmitting] = useState(false);
  const [devToken, setDevToken] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);

  const form = useForm<RegisterInput>({
    resolver: zodResolver(registerSchema),
    defaultValues: { email: "", name: "", password: "" },
  });

  const onSubmit = async (values: RegisterInput) => {
    setSubmitting(true);
    try {
      const data = await postJson<{ user: { email: string }; devVerificationToken?: string }>(
        "/api/auth/register",
        values
      );
      if (data.devVerificationToken) {
        setDevToken(data.devVerificationToken);
        toast({
          title: "Account created",
          description: "Verify your email to activate sign-in.",
        });
      } else {
        toast({
          title: "Account created",
          description: "Check your email for a verification link.",
        });
        goAuth("signin");
      }
    } catch (error) {
      if (error instanceof ApiClientError && error.code === "EMAIL_IN_USE") {
        form.setError("email", { message: "An account with this email already exists." });
      } else {
        toast({
          variant: "destructive",
          title: "Could not create account",
          description: error instanceof Error ? error.message : "Please try again.",
        });
      }
    } finally {
      setSubmitting(false);
    }
  };

  const verifyNow = async () => {
    if (!devToken) return;
    setVerifying(true);
    try {
      await postJson("/api/auth/verify-email", { token: devToken });
      toast({ title: "Email verified", description: "You can sign in now." });
      goAuth("signin");
    } catch (error) {
      toast({
        variant: "destructive",
        title: "Verification failed",
        description: error instanceof Error ? error.message : "Please try again.",
      });
    } finally {
      setVerifying(false);
    }
  };

  if (devToken) {
    return (
      <div className="space-y-4">
        <Alert>
          <MailCheck className="size-4" aria-hidden />
          <AlertTitle>Dev mode: email delivery is disabled</AlertTitle>
          <AlertDescription>
            In production this step happens by email. In this environment you can verify directly.
          </AlertDescription>
        </Alert>
        <Button className="w-full min-h-[44px]" onClick={verifyNow} disabled={verifying}>
          {verifying && <Loader2 className="size-4 animate-spin" aria-hidden />}
          Verify email now (dev token)
        </Button>
        <BackToSignIn />
      </div>
    );
  }

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
      <div className="space-y-2">
        <Label htmlFor="signup-name">Name</Label>
        <Input id="signup-name" autoComplete="name" placeholder="Jane Doe" {...form.register("name")} />
        {form.formState.errors.name && (
          <p className="text-sm text-destructive">{form.formState.errors.name.message}</p>
        )}
      </div>
      <div className="space-y-2">
        <Label htmlFor="signup-email">Email</Label>
        <Input
          id="signup-email"
          type="email"
          autoComplete="email"
          placeholder="you@company.com"
          {...form.register("email")}
        />
        {form.formState.errors.email && (
          <p className="text-sm text-destructive">{form.formState.errors.email.message}</p>
        )}
      </div>
      <div className="space-y-2">
        <Label htmlFor="signup-password">Password</Label>
        <Input
          id="signup-password"
          type="password"
          autoComplete="new-password"
          {...form.register("password")}
        />
        <p className="text-xs text-muted-foreground">At least 8 characters, with a letter and a number.</p>
        {form.formState.errors.password && (
          <p className="text-sm text-destructive">{form.formState.errors.password.message}</p>
        )}
      </div>
      <Button type="submit" className="w-full min-h-[44px]" disabled={submitting}>
        {submitting && <Loader2 className="size-4 animate-spin" aria-hidden />}
        Create account
      </Button>
      <p className="text-center text-sm text-muted-foreground">
        Already registered?{" "}
        <button
          type="button"
          className="font-medium text-foreground underline-offset-4 hover:underline"
          onClick={() => goAuth("signin")}
        >
          Sign in
        </button>
      </p>
    </form>
  );
}

function ForgotForm() {
  const goAuth = useAppView((s) => s.goAuth);
  const { toast } = useToast();
  const [submitting, setSubmitting] = useState(false);
  const [devToken, setDevToken] = useState<string | null>(null);

  const form = useForm<ForgotInput>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: "" },
  });

  const onSubmit = async (values: ForgotInput) => {
    setSubmitting(true);
    try {
      const data = await postJson<{ sent: boolean; devResetToken?: string }>(
        "/api/auth/forgot-password",
        values
      );
      if (data.devResetToken) setDevToken(data.devResetToken);
      else goAuth("signin");
      toast({ title: "If the account exists, a reset link has been sent." });
    } catch (error) {
      toast({
        variant: "destructive",
        title: "Could not send reset email",
        description: error instanceof Error ? error.message : "Please try again.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  if (devToken) {
    return (
      <div className="space-y-4">
        <Alert>
          <Info className="size-4" aria-hidden />
          <AlertTitle>Dev mode: email delivery is disabled</AlertTitle>
          <AlertDescription>Open the reset form with the dev token below.</AlertDescription>
        </Alert>
        <Button
          className="w-full min-h-[44px]"
          onClick={() => goAuth("reset", devToken)}
        >
          Open password reset (dev token)
        </Button>
        <BackToSignIn />
      </div>
    );
  }

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
      <div className="space-y-2">
        <Label htmlFor="forgot-email">Email</Label>
        <Input
          id="forgot-email"
          type="email"
          autoComplete="email"
          placeholder="you@company.com"
          {...form.register("email")}
        />
        {form.formState.errors.email && (
          <p className="text-sm text-destructive">{form.formState.errors.email.message}</p>
        )}
      </div>
      <Button type="submit" className="w-full min-h-[44px]" disabled={submitting}>
        {submitting && <Loader2 className="size-4 animate-spin" aria-hidden />}
        Send reset link
      </Button>
      <BackToSignIn />
    </form>
  );
}

function ResetForm({ presetToken }: { presetToken?: string }) {
  const goAuth = useAppView((s) => s.goAuth);
  const { toast } = useToast();
  const [submitting, setSubmitting] = useState(false);

  const form = useForm<ResetInput>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { token: presetToken ?? "", password: "" },
  });

  const onSubmit = async (values: ResetInput) => {
    setSubmitting(true);
    try {
      await postJson("/api/auth/reset-password", values);
      toast({
        title: "Password updated",
        description: "All previous sessions were signed out. Sign in with your new password.",
      });
      goAuth("signin");
    } catch (error) {
      toast({
        variant: "destructive",
        title: "Reset failed",
        description: error instanceof Error ? error.message : "Please try again.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
      <div className="space-y-2">
        <Label htmlFor="reset-token">Reset token</Label>
        <Input id="reset-token" {...form.register("token")} />
        {form.formState.errors.token && (
          <p className="text-sm text-destructive">{form.formState.errors.token.message}</p>
        )}
      </div>
      <div className="space-y-2">
        <Label htmlFor="reset-password">New password</Label>
        <Input
          id="reset-password"
          type="password"
          autoComplete="new-password"
          {...form.register("password")}
        />
        <p className="text-xs text-muted-foreground">At least 8 characters, with a letter and a number.</p>
        {form.formState.errors.password && (
          <p className="text-sm text-destructive">{form.formState.errors.password.message}</p>
        )}
      </div>
      <Button type="submit" className="w-full min-h-[44px]" disabled={submitting}>
        {submitting && <Loader2 className="size-4 animate-spin" aria-hidden />}
        Set new password
      </Button>
      <BackToSignIn />
    </form>
  );
}

function VerifyForm({ presetToken }: { presetToken?: string }) {
  const goAuth = useAppView((s) => s.goAuth);
  const { toast } = useToast();
  const [submitting, setSubmitting] = useState(false);

  const form = useForm<{ token: string }>({
    resolver: zodResolver(z.object({ token: z.string().min(10).max(200) })),
    defaultValues: { token: presetToken ?? "" },
  });

  const onSubmit = async (values: { token: string }) => {
    setSubmitting(true);
    try {
      await postJson("/api/auth/verify-email", values);
      toast({ title: "Email verified", description: "You can sign in now." });
      goAuth("signin");
    } catch (error) {
      toast({
        variant: "destructive",
        title: "Verification failed",
        description: error instanceof Error ? error.message : "Please try again.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
      <div className="space-y-2">
        <Label htmlFor="verify-token">Verification token</Label>
        <Input id="verify-token" {...form.register("token")} />
        {form.formState.errors.token && (
          <p className="text-sm text-destructive">{form.formState.errors.token.message}</p>
        )}
      </div>
      <Button type="submit" className="w-full min-h-[44px]" disabled={submitting}>
        {submitting && <Loader2 className="size-4 animate-spin" aria-hidden />}
        Verify email
      </Button>
      <BackToSignIn />
    </form>
  );
}

const TITLES: Record<string, { title: string; description: string }> = {
  signin: { title: "Welcome back", description: "Sign in to your ReplyMate workspace." },
  signup: { title: "Create your account", description: "Start with the free plan. No payment required." },
  forgot: { title: "Forgot your password?", description: "We will send a reset link to your email." },
  reset: { title: "Set a new password", description: "Your old sessions will be signed out." },
  verify: { title: "Verify your email", description: "Confirm your address to activate your account." },
};

export function AuthView() {
  const mode = useAppView((s) => s.authMode);
  const authToken = useAppView((s) => s.authToken);
  const meta = TITLES[mode] ?? TITLES.signin;

  return (
    <div className="relative min-h-screen flex flex-col bg-background">
      {/* Decorative brand backdrop */}
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="animate-blob motion-reduce:animate-none absolute -top-32 left-1/4 size-96 rounded-full bg-brand-violet/10 blur-3xl" />
        <div className="animate-blob motion-reduce:animate-none absolute bottom-0 right-0 size-80 rounded-full bg-brand-blue/10 blur-3xl [animation-delay:2s]" />
      </div>

      <header className="relative border-b border-border/70 bg-background/80 backdrop-blur">
        <div className="mx-auto flex h-14 w-full max-w-6xl items-center gap-2 px-4">
          <button
            type="button"
            className="rounded-xl outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
            onClick={() => useAppView.getState().go("landing")}
          >
            <BrandLogo />
          </button>
        </div>
      </header>

      <main className="relative flex flex-1 items-center justify-center px-4 py-10">
        <div className="w-full max-w-md">
          <Card className="shadow-lift">
            <CardHeader className="items-start gap-2">
              <span
                className="bg-gradient-brand-decor mb-1 inline-flex size-11 items-center justify-center rounded-2xl text-white shadow-pill"
                aria-hidden
              >
                <svg viewBox="0 0 24 24" className="size-6 fill-none stroke-current stroke-2">
                  <path d="M12 3l1.9 4.6L18.5 9l-4.6 1.4L12 15l-1.9-4.6L5.5 9l4.6-1.4z" strokeLinejoin="round" />
                  <path d="M18 15l.9 2.1L21 18l-2.1.9L18 21l-.9-2.1L15 18l2.1-.9z" strokeLinejoin="round" />
                </svg>
              </span>
              <CardTitle className="text-xl">{meta.title}</CardTitle>
              <CardDescription>{meta.description}</CardDescription>
            </CardHeader>
            <CardContent>
              {mode === "signin" && <SignInForm />}
              {mode === "signup" && <SignUpForm />}
              {mode === "forgot" && <ForgotForm />}
              {mode === "reset" && <ResetForm presetToken={authToken} />}
              {mode === "verify" && <VerifyForm presetToken={authToken} />}
            </CardContent>
            <CardFooter className="text-[11px] text-muted-foreground">
              Official platform APIs only · Every reply requires human approval
            </CardFooter>
          </Card>
        </div>
      </main>
    </div>
  );
}
