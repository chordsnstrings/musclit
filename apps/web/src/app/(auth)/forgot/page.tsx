import { ForgotForm } from "@/components/auth-forms";
import { Screen } from "@/components/ui";

export const metadata = { title: "Reset password" };
export default function Page() {
  return <Screen back="/login" title="Reset your password"><ForgotForm /></Screen>;
}
