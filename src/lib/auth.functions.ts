import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { runSafe } from "./safe-result";

const emailSchema = z.string().trim().email().max(160);

/** Cadastro protegido por limites de IP/e-mail. */
export const signUpSecure = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z
      .object({
        email: emailSchema,
        password: z.string().min(8).max(128),
        username: z.string().trim().max(24).optional(),
      })
      .parse(input),
  )
  .handler(async ({ data }) =>
    runSafe(async () => {
      const { secureSignUp } = await import("./auth-core.server");
      return secureSignUp(data);
    }),
  );

/** Login protegido por trava progressiva. */
export const signInSecure = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z.object({ email: emailSchema, password: z.string().min(1).max(128) }).parse(input),
  )
  .handler(async ({ data }) =>
    runSafe(async () => {
      const { secureSignIn } = await import("./auth-core.server");
      return secureSignIn(data);
    }),
  );

/** Recuperação de senha. */
export const resetPasswordSecure = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z.object({ email: emailSchema, redirectTo: z.string().url().max(400) }).parse(input),
  )
  .handler(async ({ data }) =>
    runSafe(async () => {
      const { secureResetPassword } = await import("./auth-core.server");
      return secureResetPassword(data);
    }),
  );
