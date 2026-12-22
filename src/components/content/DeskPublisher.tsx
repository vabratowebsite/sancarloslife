import Link from "next/link";

/** "About the publishers", at the foot of every Operations Desk page (licence numbers and fair housing line included). */
export function DeskPublisher() {
  return (
    <aside className="scl-publisher" aria-label="About the publishers">
      <p className="k">About the publishers</p>
      <p>
        San Carlos Life is published by Viv Kelvin (Broker Associate, DRE #01909927) and Mark Martinho (Broker, DRE #01372898) of Vabrato
        Real Estate Services (DRE #02142060), 251 Winding Way, San Carlos, CA 94070. Our community and City reporting is independent of our
        real estate business. We do not endorse or oppose City projects, candidates or ballot measures.
      </p>
      <p>
        Questions about buying or selling in San Carlos? <Link href="/contact-us/">Contact Viv and Mark</Link> or call{" "}
        <a href="tel:+16503461595">650.346.1595</a>.
      </p>
      <p className="eho">Equal Housing Opportunity. We follow fair housing laws and serve all buyers and sellers.</p>
    </aside>
  );
}
