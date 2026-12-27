import Link from "next/link";
import { redirect } from "next/navigation";
import { OrdersList } from "@/components/orders-list";
import { PageHeader, buttonClassName } from "@/components/ui";
import { currentUser } from "@/lib/auth";
import { listOrders } from "@/lib/orders";

export const dynamic = "force-dynamic";

export default async function OrdersPage() {
  const user = await currentUser();
  if (!user) redirect("/login?next=/orders");
  const orders = await listOrders(user.id);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader
        eyebrow="Order history"
        title="My Orders"
        description="Track active deliveries or revisit past baskets."
        actions={
          <Link href="/s" className={buttonClassName("outline", "sm")}>
            Continue shopping
          </Link>
        }
      />
      <OrdersList orders={orders} />
    </div>
  );
}
