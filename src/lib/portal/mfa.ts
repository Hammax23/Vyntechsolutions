import prisma from "@/lib/prisma";
import { hashToken } from "@/lib/portal/crypto";

export async function verifyCustomerMfa(userId: string, code: string): Promise<boolean> {
  const user = await prisma.customerUser.findUnique({ where: { id: userId } });
  if (!user?.mfaCodeHash || !user.mfaExpiresAt || user.mfaExpiresAt.getTime() < Date.now()) return false;
  if (user.mfaCodeHash !== hashToken(code.trim())) return false;
  await prisma.customerUser.update({
    where: { id: userId },
    data: { mfaCodeHash: null, mfaExpiresAt: null },
  });
  return true;
}
