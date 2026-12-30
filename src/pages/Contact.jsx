import React from 'react';
import { Link } from 'react-router-dom';
import { useForm, ValidationError } from '@formspree/react';
import { Mail, Phone, MapPin, Globe, Send, ShieldCheck, Clock, HelpCircle } from 'lucide-react';

const Contact = () => {
  const [state, handleSubmit] = useForm('xjgapbez');

  return (
    <div className="landing-page">
      <section className="legal-hero">
        <div className="container">
          <div className="legal-badge">
            <ShieldCheck size={15} />
            <span>Friendly Support &amp; Community Setup</span>
          </div>
          <h1>Contact SBF Consultancy (Pvt.) Ltd.</h1>
          <p className="legal-subtitle">
            Have a question about Ummah Sync or want a custom setup for your mosque, school, or
            organization? Send us a message and our team will reply within 1 business day.
          </p>
        </div>
      </section>

      <section className="contact-section" style={{ paddingTop: '3rem' }}>
        <div className="container">
          <div className="contact-wrapper">
            <div className="contact-info-panel">
              <span className="section-label">Direct Contact</span>
              <h2 style={{ fontSize: '1.8rem', marginBottom: '0.75rem', color: '#022c22' }}>
                We&apos;re Here to Help
              </h2>
              <p style={{ color: '#3b554c', lineHeight: 1.65 }}>
                Ummah Sync is created and supported by{' '}
                <strong>SBF Consultancy (Pvt.) Ltd.</strong> Reach out anytime for help with your
                account, mosque or school onboarding, or privacy questions.
              </p>

              <div className="contact-details">
                <div className="detail-item">
                  <Mail className="detail-icon" />
                  <div>
                    <h4>Email</h4>
                    <p><a href="mailto:saad@sbf-consultancy.net">saad@sbf-consultancy.net</a></p>
                  </div>
                </div>
                <div className="detail-item">
                  <Phone className="detail-icon" />
                  <div>
                    <h4>Phone</h4>
                    <p><a href="tel:+923453204802">+92-345-3204802</a></p>
                  </div>
                </div>
                <div className="detail-item">
                  <MapPin className="detail-icon" />
                  <div>
                    <h4>Location</h4>
                    <p>Karachi, Sindh, Pakistan</p>
                  </div>
                </div>
                <div className="detail-item">
                  <Globe className="detail-icon" />
                  <div>
                    <h4>Company Website</h4>
                    <p>
                      <a href="https://sbf-consultancy.net" target="_blank" rel="noopener noreferrer">
                        sbf-consultancy.net
                      </a>
                    </p>
                  </div>
                </div>
                <div className="detail-item">
                  <Clock className="detail-icon" />
                  <div>
                    <h4>Reply Time</h4>
                    <p>Within 1 business day (urgent safety reports are handled right away).</p>
                  </div>
                </div>
              </div>

              <div style={{ marginTop: '1.25rem', display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
                <Link to="/faq" className="nav-link-pill">
                  <HelpCircle size={15} /> Browse Help &amp; FAQ
                </Link>
                <Link to="/legal" className="nav-link-pill">
                  <ShieldCheck size={15} /> Legal &amp; Privacy Hub
                </Link>
              </div>
            </div>

            <div className="contact-form-panel">
              {state.succeeded ? (
                <div className="success-message" role="status">
                  <ShieldCheck size={56} color="#059669" />
                  <h2>JazakAllah Khair — Message Received</h2>
                  <p>
                    Thank you for writing to SBF Consultancy (Pvt.) Ltd. A member of our team will
                    reply to your email within 1 business day.
                  </p>
                  <button type="button" className="btn-primary" onClick={() => window.location.reload()}>
                    Send Another Message
                  </button>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="premium-form">
                  <h3>Send Us a Message</h3>
                  <p style={{ fontSize: '0.88rem', color: '#3b554c', marginBottom: '1.25rem' }}>
                    Tell us how we can help and we will get right back to you.
                  </p>

                  <div className="form-group">
                    <label htmlFor="name">Your Full Name</label>
                    <input id="name" type="text" name="name" placeholder="e.g. Tariq Mahmood" required />
                  </div>

                  <div className="form-group">
                    <label htmlFor="email">Email Address</label>
                    <input id="email" type="email" name="email" placeholder="e.g. tariq@example.com" required />
                    <ValidationError prefix="Email" field="email" errors={state.errors} />
                  </div>

                  <div className="form-group">
                    <label htmlFor="organization">Mosque, School, or Organization (Optional)</label>
                    <input id="organization" type="text" name="organization" placeholder="e.g. Al-Noor Islamic Center" />
                  </div>

                  <div className="form-group">
                    <label htmlFor="message">Your Message</label>
                    <textarea
                      id="message"
                      name="message"
                      placeholder="Write your question or request here..."
                      rows={5}
                      required
                    />
                    <ValidationError prefix="Message" field="message" errors={state.errors} />
                  </div>

                  <button type="submit" disabled={state.submitting} className="submit-btn">
                    {state.submitting ? 'Sending...' : (
                      <>
                        <span>Send Message</span>
                        <Send size={17} />
                      </>
                    )}
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};

export default Contact;
