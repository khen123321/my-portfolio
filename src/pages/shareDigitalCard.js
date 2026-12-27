export const connectShareData = {
  title: "Khen Joshua Verson",
  url: "https://khenjoshua.dev/connect",
};

export async function shareDigitalCard(browser, shareData = connectShareData) {
  if (typeof browser.share === "function") {
    try {
      await browser.share(shareData);
      return "shared";
    } catch (error) {
      if (error?.name === "AbortError") return "cancelled";
    }
  }

  try {
    await browser.clipboard.writeText(shareData.url);
    return "copied";
  } catch {
    return "manual";
  }
}
