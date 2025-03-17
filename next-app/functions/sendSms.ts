import { postToCronTestChannel } from "./discord/postToDiscordCronTestChannel";
import { postToSentMessages } from "./discord/postToSentMessages";

type SendSmsOptions = {
  to: string;
  message: string;
};

export async function sendSms({ to, message }: SendSmsOptions): Promise<void> {
  if (process.env.NODE_ENV !== "production") {
    console.warn({
      msg: "Not on prod so skipping sending message",
      to,
      message,
    });

    await postToCronTestChannel({
      to,
      message,
    });
    return;
  }
  try {
    const url = new URL("https://api.voodoosms.com/sendsms");

    const response = await fetch(url.toString(), {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.VOODOO_SMS_API_KEY}` },
      body: JSON.stringify({
        from: "Bin Day",
        to,
        msg: message,
      }),
    });
    const data = await response.json();
    console.log({ data });
    if (data.error) {
      throw data.error.msg;
    } else {
      await postToSentMessages({
        message,
        to,
      });
    }
    return data;
  } catch (error) {
    console.error("Failed to send SMS: ", error);
  }
}
