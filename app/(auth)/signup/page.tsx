"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { signUp } from "@/lib/actions/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { LanguageToggle } from "@/components/shared/LanguageToggle";
import { Sprout, Eye, EyeOff } from "lucide-react";
import type { Locale } from "@/lib/types";

export default function SignupPage() {
  const t = useTranslations("auth");
  const tCommon = useTranslations("common");
  const router = useRouter();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [language, setLanguage] = useState<Locale>("gu");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setError("");
    setInfo("");
    if (password !== confirm) {
      setError(t("passwordMismatch"));
      return;
    }
    if (password.length < 6) {
      setError(t("passwordTooShort"));
      return;
    }
    setLoading(true);
    const result = await signUp({
      name,
      email,
      password,
      preferred_language: language,
    });
    setLoading(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    if (result.needsEmailConfirm) {
      setInfo(t("checkEmail"));
      return;
    }
    router.push("/pin");
    router.refresh();
  };

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <div className="flex justify-end p-4">
        <LanguageToggle />
      </div>
      <div className="flex-1 flex flex-col items-center justify-center px-6 pb-12">
        <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center mb-6">
          <Sprout className="h-8 w-8 text-primary" />
        </div>
        <h1 className="text-2xl font-bold mb-8">{t("signupTitle")}</h1>

        <form onSubmit={onSubmit} className="w-full max-w-sm space-y-4">
          <div>
            <Label htmlFor="name">{t("nameLabel")}</Label>
            <Input
              id="name"
              autoComplete="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-2"
              required
            />
          </div>
          <div>
            <Label htmlFor="email">{t("emailLabel")}</Label>
            <Input
              id="email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-2"
              required
            />
          </div>
          <div>
            <Label htmlFor="password">{t("passwordLabel")}</Label>
            <div className="relative mt-2">
              <Input
                id="password"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={6}
              />
              <button
                type="button"
                className="absolute right-2 top-1/2 -translate-y-1/2 min-h-10 min-w-10 flex items-center justify-center"
                onClick={() => setShowPassword((s) => !s)}
                aria-label={showPassword ? t("hidePassword") : t("showPassword")}
              >
                {showPassword ? (
                  <EyeOff className="h-5 w-5" />
                ) : (
                  <Eye className="h-5 w-5" />
                )}
              </button>
            </div>
          </div>
          <div>
            <Label htmlFor="confirm">{t("confirmPassword")}</Label>
            <Input
              id="confirm"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              className="mt-2"
              required
            />
          </div>
          <div>
            <Label>{t("languageLabel")}</Label>
            <div className="flex gap-2 mt-2">
              <Button
                type="button"
                variant={language === "gu" ? "default" : "outline"}
                className="flex-1"
                onClick={() => setLanguage("gu")}
              >
                {tCommon("languageGu")}
              </Button>
              <Button
                type="button"
                variant={language === "en" ? "default" : "outline"}
                className="flex-1"
                onClick={() => setLanguage("en")}
              >
                {tCommon("languageEn")}
              </Button>
            </div>
          </div>
          {error && <p className="text-danger text-sm">{error}</p>}
          {info && <p className="text-success text-sm">{info}</p>}
          <Button type="submit" className="w-full" size="lg" disabled={loading}>
            {loading ? tCommon("loading") : t("signup")}
          </Button>
          <p className="text-center text-sm">
            <Link href="/login" className="text-primary">
              {t("haveAccount")}
            </Link>
          </p>
        </form>
      </div>
    </div>
  );
}
