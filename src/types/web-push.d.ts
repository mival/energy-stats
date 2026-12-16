// Types for the part of web-push 4 that the app uses. The package has no types.
declare module "web-push" {
  export type PushSubscription = {
    endpoint: string;
    keys: { p256dh: string; auth: string };
  };
  export type VapidDetails = {
    subject: string;
    publicKey: string;
    privateKey: string;
  };
  export function sendNotification(
    subscription: PushSubscription,
    payload?: string,
    options?: {
      vapidDetails?: VapidDetails;
      TTL?: number;
      timeout?: number;
      urgency?: "very-low" | "low" | "normal" | "high";
      topic?: string;
    },
  ): Promise<{ statusCode: number }>;
  export function generateVAPIDKeys(): {
    publicKey: string;
    privateKey: string;
  };
  export class WebPushError extends Error {
    statusCode: number;
  }
}
