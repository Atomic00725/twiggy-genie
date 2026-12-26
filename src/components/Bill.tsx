import type { ReactNode } from "react";
import { rupees } from "@/lib/rupees";
import styles from "./Bill.module.css";
import { DietMark, Spice, type VegType } from "./DietMark";

interface Item {
  dish_id: string;
  name: string;
  price: number;
  quantity: number;
  veg_type?: VegType;
  spice_level?: number;
}

interface Props {
  restaurant: string;
  items: Item[];
  total: number;
  /** A new stamp comes down on the paper with a little animation. */
  stamp?: string;
  /** Only the live cart has + and − buttons. */
  onChange?: (dishId: string, quantity: number) => void;
  disabled?: boolean;
  children?: ReactNode;
}

/** A paper bill. The live cart, the preview and a placed order all look like this. */
export function Bill({ restaurant, items, total, stamp, onChange, disabled, children }: Props) {
  return (
    <div className={styles.shadow}>
      <section className={`paper ${styles.bill}`}>
        <h2>{restaurant}</h2>
        <ul>
          {items.map(({ dish_id, name, price, quantity, veg_type, spice_level }) => (
            <li key={dish_id}>
              <span className={styles.name}>
                {veg_type && <DietMark type={veg_type} />}
                <span>
                  {name} <Spice level={spice_level ?? 0} />
                </span>
              </span>
              {onChange ? (
                <span className={styles.stepper}>
                  <button disabled={disabled} onClick={() => onChange(dish_id, quantity - 1)} aria-label={`One less ${name}`}>
                    −
                  </button>
                  <span>{quantity}</span>
                  <button disabled={disabled} onClick={() => onChange(dish_id, quantity + 1)} aria-label={`One more ${name}`}>
                    +
                  </button>
                </span>
              ) : (
                <span className={styles.quantity}>× {quantity}</span>
              )}
              <span className={styles.price}>{rupees(price * quantity)}</span>
            </li>
          ))}
        </ul>
        <p className={styles.total}>
          Total <span>{rupees(total)}</span>
        </p>
        {children}
        {stamp && (
          <span key={stamp} className={styles.stamp}>
            {stamp}
          </span>
        )}
      </section>
    </div>
  );
}
