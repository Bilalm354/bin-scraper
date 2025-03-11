import dotenv from "dotenv";
import { envSchema } from "./envSchema";
dotenv.config();

export const parsedEnvs = envSchema.parse(process.env);
