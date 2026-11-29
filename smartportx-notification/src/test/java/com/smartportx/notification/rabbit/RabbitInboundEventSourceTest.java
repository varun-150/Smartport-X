package com.smartportx.notification.rabbit;

import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.smartportx.notification.service.NotificationEventRouter;
import org.junit.jupiter.api.Test;
import org.slf4j.LoggerFactory;
import org.springframework.amqp.AmqpRejectAndDontRequeueException;
import org.springframework.amqp.core.Message;
import org.springframework.amqp.core.MessageProperties;

import java.nio.charset.StandardCharsets;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;

class RabbitInboundEventSourceTest {
    @Test
    void malformedPayloadIsRejectedWithoutLeakingItThroughLogsOrException() {
        var router = mock(NotificationEventRouter.class);
        var source = new RabbitInboundEventSource(new ObjectMapper(), router);
        var logger = (Logger) LoggerFactory.getLogger(RabbitInboundEventSource.class);
        var appender = new ListAppender<ILoggingEvent>();
        appender.start();
        logger.addAppender(appender);
        try {
            var message = new Message("secret-marker-invalid-json".getBytes(StandardCharsets.UTF_8),
                    new MessageProperties());
            assertThatThrownBy(() -> source.onDomainEvent(message))
                    .isInstanceOf(AmqpRejectAndDontRequeueException.class)
                    .hasMessage("Malformed domain event")
                    .hasNoCause();
            assertThat(appender.list).isNotEmpty().allSatisfy(event -> {
                assertThat(event.getFormattedMessage()).doesNotContain("secret-marker");
                assertThat(event.getThrowableProxy()).isNull();
            });
            verifyNoInteractions(router);
        } finally {
            logger.detachAppender(appender);
            appender.stop();
        }
    }
}
