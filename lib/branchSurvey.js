import { activeBranches } from "@/lib/branchDirectory";
import { attachBranchOptions, surveyUsesBranches } from "@/lib/branchList";

export async function surveyWithBranches(survey) {
  if (!survey) return null;
  const plain = typeof survey.toObject === "function" ? survey.toObject() : survey;
  if (!surveyUsesBranches(plain)) return plain;
  return attachBranchOptions(plain, await activeBranches(plain.teamId));
}
