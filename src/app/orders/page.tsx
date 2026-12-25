import Link from "next/link";
import { redirect } from "next/navigation";
import { OrdersList } from "@/components/orders-list";
import { currentUser } from "@/lib/auth";
import { listOrders } from "@/lib/orders";

export const dynamic = "force-dynamic";

export default async function OrdersPage() {
  const user = await currentUser();
  if (!user) redirect("/login?next=/orders");
  const orders = await listOrders(user.id);

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-page-title text-deep">My Orders</h1>
          <p className="text-supporting mt-0.5">Track active deliveries or revisit past baskets.</p>
        </div>
        <Link href="/" className="text-[13px] font-bold text-forest hover:underline">
          Continue shopping →
        </Link>
      </div>
      <OrdersList orders={orders} />
    </div>
  );
}
