import { BinCollectionDetails } from "@/interfaces/BinCollectionDetails";

export interface BinFetchData {
  binCollectionDetails?: BinCollectionDetails[];
  message: string;
  nextDate: Date | null;
}
