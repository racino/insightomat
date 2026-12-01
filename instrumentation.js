export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { startCampaignWorker } = await import("./lib/campaignSend.js");
  startCampaignWorker();
}

