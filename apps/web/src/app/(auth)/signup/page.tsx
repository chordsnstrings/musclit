import { SignUpForm } from "@/components/auth-forms";
import { Screen } from "@/components/ui";

export const metadata = { title: "Create account" };
export default function Page() {
  return <Screen back="/" title="Create your account"><SignUpForm /></Screen>;
}
